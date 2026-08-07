import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  createProFreeShippingDiscount,
  allowProDiscountToCombineWithShipping,
} from "../wishlist-pro.server";

// Tags the membership product so a collection can target "every product
// except this one" for the Pro discount — otherwise a member re-buying the
// membership would get 10% off the membership purchase itself.
const MEMBERSHIP_PRODUCT_TAG = "wishlist-pro-membership";

const CREATE_MEMBERSHIP_PRODUCT = `#graphql
  mutation CreateWishlistMembershipProduct($product: ProductCreateInput!) {
    productCreate(product: $product) {
      product {
        id
        variants(first: 1) {
          edges { node { id } }
        }
      }
      userErrors { field message }
    }
  }
`;

const ADD_MEMBERSHIP_TAG = `#graphql
  mutation AddWishlistMembershipTag($id: ID!, $tags: [String!]!) {
    tagsAdd(id: $id, tags: $tags) {
      userErrors { field message }
    }
  }
`;

const CREATE_DISCOUNT_ELIGIBLE_COLLECTION = `#graphql
  mutation CreateWishlistDiscountCollection($input: CollectionInput!) {
    collectionCreate(input: $input) {
      collection { id }
      userErrors { field message }
    }
  }
`;

const UPDATE_MEMBERSHIP_VARIANT_PRICE = `#graphql
  mutation UpdateWishlistMembershipVariantPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) {
      productVariants { id price }
      userErrors { field message }
    }
  }
`;

const FIND_ONLINE_STORE_PUBLICATION = `#graphql
  query FindOnlineStorePublication {
    publications(first: 10) {
      nodes { id name }
    }
  }
`;

const PUBLISH_MEMBERSHIP_PRODUCT = `#graphql
  mutation PublishWishlistMembershipProduct($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      userErrors { field message }
    }
  }
`;

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);

  const plan = await db.pricingPlan.findUnique({
    where: { shop: session.shop },
  });

  const pendingFreeShippingCount = await db.proCustomer.count({
    where: { shop: session.shop, freeShippingDiscountId: null },
  });

  return {
    planName: plan?.planName ?? "",
    price: plan?.price ?? 0,
    interval: plan?.interval ?? "MONTHLY",
    features: plan?.features ?? "",
    pendingFreeShippingCount,
    membershipProductId: plan?.membershipProductId ?? null,
    membershipVariantId: plan?.membershipVariantId ?? null,
  };
};

export const action = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "sync-membership-product") {
    const plan = await db.pricingPlan.findUnique({
      where: { shop: session.shop },
    });

    if (!plan || plan.price <= 0) {
      return {
        membershipError:
          "Set a price greater than $0 and save before creating the membership product.",
      };
    }

    const priceString = plan.price.toFixed(2);
    let productId = plan.membershipProductId;
    let variantGid = plan.membershipVariantId
      ? `gid://shopify/ProductVariant/${plan.membershipVariantId}`
      : null;
    let isNewProduct = false;

    if (!productId) {
      const productResponse = await admin.graphql(CREATE_MEMBERSHIP_PRODUCT, {
        variables: {
          product: {
            title: `${plan.planName || "Wishlist Pro"} Membership`,
            status: "ACTIVE",
            tags: [MEMBERSHIP_PRODUCT_TAG],
          },
        },
      });
      const productJson = await productResponse.json();
      const productErrors = productJson.data?.productCreate?.userErrors ?? [];
      if (productErrors.length > 0) {
        return { membershipError: "Failed to create product", membershipErrors: productErrors };
      }

      const product = productJson.data.productCreate.product;
      productId = product.id;
      variantGid = product.variants.edges[0].node.id;
      isNewProduct = true;
    }

    const variantResponse = await admin.graphql(UPDATE_MEMBERSHIP_VARIANT_PRICE, {
      variables: {
        productId,
        variants: [
          {
            id: variantGid,
            price: priceString,
            inventoryItem: { requiresShipping: false },
          },
        ],
      },
    });
    const variantJson = await variantResponse.json();
    const variantErrors =
      variantJson.data?.productVariantsBulkUpdate?.userErrors ?? [];
    if (variantErrors.length > 0) {
      return { membershipError: "Failed to set product price", membershipErrors: variantErrors };
    }

    // Tagging is idempotent, so this runs for both new and existing
    // products — it also repairs products created before the discount
    // exclusion tag existed.
    await admin.graphql(ADD_MEMBERSHIP_TAG, {
      variables: { id: productId, tags: [MEMBERSHIP_PRODUCT_TAG] },
    });

    let discountEligibleCollectionId = plan.discountEligibleCollectionId;
    if (!discountEligibleCollectionId) {
      const collectionResponse = await admin.graphql(
        CREATE_DISCOUNT_ELIGIBLE_COLLECTION,
        {
          variables: {
            input: {
              title: "Wishlist Pro discount eligible",
              ruleSet: {
                appliedDisjunctively: false,
                rules: [
                  {
                    column: "TAG",
                    relation: "NOT_EQUALS",
                    condition: MEMBERSHIP_PRODUCT_TAG,
                  },
                ],
              },
            },
          },
        },
      );
      const collectionJson = await collectionResponse.json();
      discountEligibleCollectionId =
        collectionJson.data?.collectionCreate?.collection?.id ?? null;
    }

    if (isNewProduct) {
      const publicationsResponse = await admin.graphql(FIND_ONLINE_STORE_PUBLICATION);
      const publicationsJson = await publicationsResponse.json();
      const onlineStore = publicationsJson.data?.publications?.nodes?.find(
        (node) => node.name === "Online Store",
      );

      if (onlineStore) {
        await admin.graphql(PUBLISH_MEMBERSHIP_PRODUCT, {
          variables: {
            id: productId,
            input: [{ publicationId: onlineStore.id }],
          },
        });
      }
    }

    const membershipVariantId = variantGid.split("/").pop();
    await db.pricingPlan.update({
      where: { shop: session.shop },
      data: {
        membershipProductId: productId,
        membershipVariantId,
        discountEligibleCollectionId,
      },
    });

    return {
      membershipProductId: productId,
      membershipVariantId,
    };
  }

  if (intent === "backfill-free-shipping") {
    const proCustomers = await db.proCustomer.findMany({
      where: { shop: session.shop },
    });

    let updated = 0;
    const failures = [];
    for (const proCustomer of proCustomers) {
      const customerGid = `gid://shopify/Customer/${proCustomer.customerId}`;
      let freeShippingDiscountId = proCustomer.freeShippingDiscountId;

      if (!freeShippingDiscountId) {
        const result = await createProFreeShippingDiscount(admin, customerGid);
        if (result.errors) {
          failures.push({ customerId: proCustomer.customerId, errors: result.errors });
          continue;
        }
        freeShippingDiscountId = result.discountId;
      }

      // Also needed for customers who already had free shipping created but
      // whose original percentage discount predates the combinesWith fix.
      const combineResult = await allowProDiscountToCombineWithShipping(
        admin,
        proCustomer.discountId,
      );
      if (combineResult.errors) {
        failures.push({ customerId: proCustomer.customerId, errors: combineResult.errors });
        continue;
      }

      await db.proCustomer.update({
        where: { id: proCustomer.id },
        data: { freeShippingDiscountId },
      });
      updated++;
    }

    const pendingFreeShippingCount = await db.proCustomer.count({
      where: { shop: session.shop, freeShippingDiscountId: null },
    });

    return {
      backfill: { total: proCustomers.length, updated, failures },
      pendingFreeShippingCount,
    };
  }

  const planName = String(formData.get("planName") ?? "");
  const price = Number(formData.get("price") ?? 0);
  const interval = String(formData.get("interval") ?? "MONTHLY");
  const features = String(formData.get("features") ?? "");

  const plan = await db.pricingPlan.upsert({
    where: { shop: session.shop },
    update: { planName, price, interval, features },
    create: { shop: session.shop, planName, price, interval, features },
  });

  return {
    planName: plan.planName,
    price: plan.price,
    interval: plan.interval,
    features: plan.features,
  };
};

export default function PricingPage() {
  const initialData = useLoaderData();
  const fetcher = useFetcher();
  const backfillFetcher = useFetcher();
  const syncProductFetcher = useFetcher();
  const shopify = useAppBridge();

  const [form, setForm] = useState(initialData);
  const [pendingFreeShippingCount, setPendingFreeShippingCount] = useState(
    initialData.pendingFreeShippingCount,
  );
  const [membershipProductId, setMembershipProductId] = useState(
    initialData.membershipProductId,
  );

  const isSaving =
    fetcher.state === "submitting" || fetcher.state === "loading";
  const isBackfilling =
    backfillFetcher.state === "submitting" ||
    backfillFetcher.state === "loading";
  const isSyncingProduct =
    syncProductFetcher.state === "submitting" ||
    syncProductFetcher.state === "loading";

  useEffect(() => {
    if (fetcher.data) {
      setForm(fetcher.data);
      shopify.toast.show("Pricing plan saved");
    }
  }, [fetcher.data, shopify]);

  useEffect(() => {
    if (backfillFetcher.data?.backfill) {
      const { updated, total, failures } = backfillFetcher.data.backfill;
      setPendingFreeShippingCount(backfillFetcher.data.pendingFreeShippingCount);
      shopify.toast.show(
        failures.length > 0
          ? `Added free shipping for ${updated}/${total} members (${failures.length} failed)`
          : `Added free shipping for ${updated} of ${total} member(s)`,
      );
    }
  }, [backfillFetcher.data, shopify]);

  useEffect(() => {
    if (syncProductFetcher.data?.membershipError) {
      shopify.toast.show(syncProductFetcher.data.membershipError, { isError: true });
    } else if (syncProductFetcher.data?.membershipProductId) {
      setMembershipProductId(syncProductFetcher.data.membershipProductId);
      shopify.toast.show("Membership product ready");
    }
  }, [syncProductFetcher.data, shopify]);

  const updateField = (field) => (event) => {
    const value = event.currentTarget.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    fetcher.submit(form, { method: "POST" });
  };

  const handleSyncMembershipProduct = () => {
    syncProductFetcher.submit(
      { intent: "sync-membership-product" },
      { method: "POST" },
    );
  };

  const handleBackfillFreeShipping = () => {
    backfillFetcher.submit(
      { intent: "backfill-free-shipping" },
      { method: "POST" },
    );
  };

  const planConfigured = Boolean(form.planName) && Number(form.price) > 0;

  return (
    <s-page heading="Pricing">
      <s-section>
        <s-stack direction="inline" gap="base" alignItems="center">
          <s-badge tone={planConfigured ? "success" : "neutral"} icon="check-circle">
            {planConfigured ? "Plan configured" : "Plan not set up"}
          </s-badge>
          <s-badge tone={membershipProductId ? "success" : "neutral"} icon="cart">
            {membershipProductId ? "Membership product live" : "Product not created"}
          </s-badge>
          {pendingFreeShippingCount > 0 && (
            <s-badge tone="warning" icon="alert-triangle">
              {pendingFreeShippingCount} member(s) need attention
            </s-badge>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Plan details">
        <s-paragraph tone="neutral" color="subdued">
          This is the plan customers see on the storefront Pro membership
          page — the price here is what the real product will be sold for.
        </s-paragraph>
        <s-grid gridTemplateColumns="1fr 1fr" gap="base">
          <s-text-field
            label="Plan name"
            name="planName"
            icon="product"
            value={form.planName}
            onInput={updateField("planName")}
          ></s-text-field>
          <s-money-field
            label="Price"
            name="price"
            value={String(form.price)}
            onInput={updateField("price")}
          ></s-money-field>
        </s-grid>
        <s-select
          label="Billing interval"
          name="interval"
          value={form.interval}
          onChange={updateField("interval")}
        >
          <s-option value="MONTHLY">Monthly</s-option>
          <s-option value="ANNUAL">Annual</s-option>
        </s-select>
      </s-section>

      <s-section heading="Features">
        <s-paragraph tone="neutral" color="subdued">
          List additional features or options included in this plan, one per
          line — shown as a checklist on the storefront Pro card.
        </s-paragraph>
        <s-text-area
          label="Features"
          name="features"
          rows={4}
          value={form.features}
          onInput={updateField("features")}
        ></s-text-area>
      </s-section>

      <s-divider direction="inline"></s-divider>

      <s-section heading="Membership product">
        <s-stack direction="inline" gap="base" alignItems="center">
          <s-badge tone={membershipProductId ? "success" : "neutral"}>
            {membershipProductId ? "Active" : "Not created"}
          </s-badge>
        </s-stack>
        <s-paragraph tone="neutral" color="subdued">
          {membershipProductId
            ? "Customers buy this real product to become a Wishlist Pro member for 30 days. Re-sync it any time you change the price above."
            : "Create the real Shopify product customers purchase (at the price set above) to become a Wishlist Pro member for 30 days."}
        </s-paragraph>
        <s-button
          icon={membershipProductId ? "refresh" : "plus"}
          onClick={handleSyncMembershipProduct}
          {...(isSyncingProduct ? { loading: true } : {})}
        >
          {membershipProductId
            ? "Re-sync Pro Membership product price"
            : "Create Pro Membership product"}
        </s-button>
      </s-section>

      <s-section heading="Existing Pro members">
        {pendingFreeShippingCount > 0 ? (
          <s-banner heading="Some members are missing free shipping" tone="warning">
            {pendingFreeShippingCount} Pro member(s) are missing the free
            shipping discount. Run this to repair it — it also re-checks
            that their percentage discount is set to combine with shipping.
          </s-banner>
        ) : (
          <s-banner heading="All Pro members are up to date" tone="success">
            Every Pro member currently has both discounts applied correctly.
          </s-banner>
        )}
        <s-button
          icon="refresh"
          onClick={handleBackfillFreeShipping}
          {...(isBackfilling ? { loading: true } : {})}
        >
          Fix free shipping for existing Pro members
        </s-button>
      </s-section>

      <s-button
        slot="primary-action"
        variant="primary"
        icon="save"
        onClick={handleSave}
        {...(isSaving ? { loading: true } : {})}
      >
        Save
      </s-button>
    </s-page>
  );
}

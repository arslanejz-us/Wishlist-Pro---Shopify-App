import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  createProPercentageDiscount,
  createProFreeShippingDiscount,
  setProMetafield,
} from "../wishlist-pro.server";

const MEMBERSHIP_DAYS = 30;

// Grants (or renews) Wishlist Pro when the order that just got paid contains
// the membership product configured on the Pricing admin page. Errors are
// logged and swallowed rather than thrown — Shopify retries webhooks on
// non-2xx responses, and a bad/unexpected payload shouldn't retry forever.
export const action = async ({ request }) => {
  const { payload, session, topic, shop, admin } =
    await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  if (!session || !admin) return new Response();

  try {
    const plan = await db.pricingPlan.findUnique({ where: { shop } });
    if (!plan?.membershipVariantId) return new Response();

    const lineItems = payload.line_items ?? [];
    const purchasedMembership = lineItems.some(
      (item) => String(item.variant_id) === plan.membershipVariantId,
    );
    if (!purchasedMembership) return new Response();

    const customerId = payload.customer?.id;
    if (!customerId) return new Response();

    const customerIdString = String(customerId);
    const customerGid = `gid://shopify/Customer/${customerIdString}`;
    const expiresAt = new Date(
      Date.now() + MEMBERSHIP_DAYS * 24 * 60 * 60 * 1000,
    );

    const existing = await db.proCustomer.findUnique({
      where: { shop_customerId: { shop, customerId: customerIdString } },
    });

    if (existing) {
      let discountId = existing.discountId;
      let freeShippingDiscountId = existing.freeShippingDiscountId;

      if (!discountId) {
        const result = await createProPercentageDiscount(
          admin,
          customerGid,
          plan.discountEligibleCollectionId,
        );
        if (!result.errors) discountId = result.discountId;
      }
      if (!freeShippingDiscountId) {
        const result = await createProFreeShippingDiscount(admin, customerGid);
        if (!result.errors) freeShippingDiscountId = result.discountId;
      }

      await db.proCustomer.update({
        where: { id: existing.id },
        data: { discountId, freeShippingDiscountId, expiresAt },
      });

      return new Response();
    }

    const discountResult = await createProPercentageDiscount(
      admin,
      customerGid,
      plan.discountEligibleCollectionId,
    );
    if (discountResult.errors) {
      console.error("Failed to create Pro discount", discountResult.errors);
      return new Response();
    }

    const freeShippingResult = await createProFreeShippingDiscount(
      admin,
      customerGid,
    );
    if (freeShippingResult.errors) {
      console.error(
        "Failed to create Pro free shipping discount",
        freeShippingResult.errors,
      );
    }

    await setProMetafield(admin, customerGid, "true");

    await db.proCustomer.create({
      data: {
        shop,
        customerId: customerIdString,
        discountId: discountResult.discountId,
        freeShippingDiscountId: freeShippingResult.discountId ?? null,
        expiresAt,
      },
    });
  } catch (error) {
    console.error("Failed to process orders/paid webhook", error);
  }

  return new Response();
};

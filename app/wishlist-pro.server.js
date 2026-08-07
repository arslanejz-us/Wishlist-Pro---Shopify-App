const DISCOUNT_PERCENTAGE = 0.1;

const CREATE_PRO_DISCOUNT = `#graphql
  mutation CreateWishlistProDiscount($discount: DiscountAutomaticBasicInput!) {
    discountAutomaticBasicCreate(automaticBasicDiscount: $discount) {
      automaticDiscountNode { id }
      userErrors { field message }
    }
  }
`;

const DELETE_PRO_DISCOUNT = `#graphql
  mutation DeleteWishlistProDiscount($id: ID!) {
    discountAutomaticDelete(id: $id) {
      deletedAutomaticDiscountId
      userErrors { field message }
    }
  }
`;

const SET_PRO_METAFIELD = `#graphql
  mutation SetWishlistProMetafield($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id }
      userErrors { field message }
    }
  }
`;

// `excludeCollectionId` should be the "discount eligible" collection created
// alongside the membership product (everything tagged other than the
// membership product itself) — without it, a Pro member re-buying the
// membership would get 10% off the membership purchase too.
export async function createProPercentageDiscount(
  admin,
  customerGid,
  excludeCollectionId,
) {
  const items = excludeCollectionId
    ? { collections: { add: [excludeCollectionId] } }
    : { all: true };

  const response = await admin.graphql(CREATE_PRO_DISCOUNT, {
    variables: {
      discount: {
        title: "Wishlist Pro — 10% off",
        startsAt: new Date().toISOString(),
        customerGets: {
          value: { percentage: DISCOUNT_PERCENTAGE },
          items,
        },
        context: {
          customers: { add: [customerGid] },
        },
        combinesWith: { shippingDiscounts: true },
      },
    },
  });
  const json = await response.json();
  const userErrors = json.data?.discountAutomaticBasicCreate?.userErrors ?? [];

  if (userErrors.length > 0) {
    return { errors: userErrors };
  }

  return {
    discountId: json.data.discountAutomaticBasicCreate.automaticDiscountNode.id,
  };
}

// Best-effort: a discount may already be gone (manually deleted by the
// merchant), so individual failures are reported but never thrown — this
// runs on the lazy-expiry path where cleanup failure shouldn't block
// un-Pro-ing the customer.
export async function revokeProDiscounts(
  admin,
  discountId,
  freeShippingDiscountId,
) {
  const errors = [];

  for (const id of [discountId, freeShippingDiscountId]) {
    if (!id) continue;
    const response = await admin.graphql(DELETE_PRO_DISCOUNT, {
      variables: { id },
    });
    const json = await response.json();
    const userErrors = json.data?.discountAutomaticDelete?.userErrors ?? [];
    if (userErrors.length > 0) errors.push(...userErrors);
  }

  return errors.length > 0 ? { errors } : { ok: true };
}

export async function setProMetafield(admin, customerGid, value) {
  const response = await admin.graphql(SET_PRO_METAFIELD, {
    variables: {
      metafields: [
        {
          ownerId: customerGid,
          namespace: "$app",
          key: "wishlist_pro",
          type: "boolean",
          value,
        },
      ],
    },
  });
  const json = await response.json();
  const userErrors = json.data?.metafieldsSet?.userErrors ?? [];

  if (userErrors.length > 0) {
    return { errors: userErrors };
  }

  return { ok: true };
}

export const CREATE_PRO_FREE_SHIPPING = `#graphql
  mutation CreateWishlistProFreeShipping($discount: DiscountAutomaticFreeShippingInput!) {
    discountAutomaticFreeShippingCreate(freeShippingAutomaticDiscount: $discount) {
      automaticDiscountNode { id }
      userErrors { field message }
    }
  }
`;

const UPDATE_DISCOUNT_COMBINES_WITH = `#graphql
  mutation UpdateWishlistProDiscountCombine($id: ID!, $discount: DiscountAutomaticBasicInput!) {
    discountAutomaticBasicUpdate(id: $id, automaticBasicDiscount: $discount) {
      automaticDiscountNode { id }
      userErrors { field message }
    }
  }
`;

// Discounts created before combinesWith.shippingDiscounts was added to the
// percentage discount default to not combining with anything, so the free
// shipping discount silently gets dropped at checkout even once it exists.
export async function allowProDiscountToCombineWithShipping(admin, discountId) {
  const response = await admin.graphql(UPDATE_DISCOUNT_COMBINES_WITH, {
    variables: {
      id: discountId,
      discount: { combinesWith: { shippingDiscounts: true } },
    },
  });
  const json = await response.json();
  const userErrors = json.data?.discountAutomaticBasicUpdate?.userErrors ?? [];

  if (userErrors.length > 0) {
    return { errors: userErrors };
  }

  return { ok: true };
}

export async function createProFreeShippingDiscount(admin, customerGid) {
  const response = await admin.graphql(CREATE_PRO_FREE_SHIPPING, {
    variables: {
      discount: {
        title: "Wishlist Pro — Free shipping",
        startsAt: new Date().toISOString(),
        destination: { all: true },
        context: {
          customers: { add: [customerGid] },
        },
        combinesWith: { orderDiscounts: true, productDiscounts: true },
      },
    },
  });
  const json = await response.json();
  const userErrors =
    json.data?.discountAutomaticFreeShippingCreate?.userErrors ?? [];

  if (userErrors.length > 0) {
    return { errors: userErrors };
  }

  return {
    discountId:
      json.data.discountAutomaticFreeShippingCreate.automaticDiscountNode.id,
  };
}

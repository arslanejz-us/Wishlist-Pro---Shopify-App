import { authenticate } from "../shopify.server";
import db from "../db.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);

  if (!session) {
    return Response.json({
      planName: "",
      price: 0,
      interval: "MONTHLY",
      features: "",
      variantId: null,
    });
  }

  const plan = await db.pricingPlan.findUnique({
    where: { shop: session.shop },
  });

  return Response.json({
    planName: plan?.planName ?? "",
    price: plan?.price ?? 0,
    interval: plan?.interval ?? "MONTHLY",
    features: plan?.features ?? "",
    variantId: plan?.membershipVariantId ?? null,
  });
};

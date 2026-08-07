import { authenticate } from "../shopify.server";
import db from "../db.server";
import { revokeProDiscounts, setProMetafield } from "../wishlist-pro.server";

// Pro status is granted by the orders/paid webhook (webhooks.orders.paid.jsx)
// after a real purchase, not by this route — there's no POST action here
// anymore. This loader only reports status, and lazily expires it once the
// customer's 30-day membership has lapsed (no cron needed: the check runs
// whenever the storefront widget asks "is this customer Pro?").
export const loader = async ({ request }) => {
  const { session, admin } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const customerId = url.searchParams.get("logged_in_customer_id");

  if (!session || !customerId) {
    return Response.json({ isPro: false });
  }

  const proCustomer = await db.proCustomer.findUnique({
    where: { shop_customerId: { shop: session.shop, customerId } },
  });

  if (!proCustomer) {
    return Response.json({ isPro: false });
  }

  const isExpired =
    proCustomer.expiresAt && proCustomer.expiresAt < new Date();

  if (!isExpired) {
    return Response.json({ isPro: true });
  }

  if (admin) {
    const customerGid = `gid://shopify/Customer/${customerId}`;
    await revokeProDiscounts(
      admin,
      proCustomer.discountId,
      proCustomer.freeShippingDiscountId,
    );
    await setProMetafield(admin, customerGid, "false");
  }

  await db.proCustomer.delete({ where: { id: proCustomer.id } });

  return Response.json({ isPro: false });
};

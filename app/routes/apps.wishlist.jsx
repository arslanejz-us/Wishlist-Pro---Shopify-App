import { authenticate } from "../shopify.server";
import db from "../db.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const customerId = url.searchParams.get("logged_in_customer_id");

  if (!session || !customerId) {
    return Response.json({ productIds: [] });
  }

  const items = await db.wishlistItem.findMany({
    where: { shop: session.shop, customerId },
    select: { productId: true },
  });

  return Response.json({ productIds: items.map((item) => item.productId) });
};

export const action = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const customerId = url.searchParams.get("logged_in_customer_id");

  if (!session || !customerId) {
    return Response.json(
      { error: "Customer must be logged in" },
      { status: 401 },
    );
  }

  const { productId } = await request.json();
  if (!productId) {
    return Response.json({ error: "productId is required" }, { status: 400 });
  }

  const shop = session.shop;
  const existing = await db.wishlistItem.findUnique({
    where: { shop_customerId_productId: { shop, customerId, productId } },
  });

  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
    return Response.json({ added: false });
  }

  await db.wishlistItem.create({ data: { shop, customerId, productId } });
  return Response.json({ added: true });
};

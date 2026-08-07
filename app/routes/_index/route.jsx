import { redirect, Form, useLoaderData } from "react-router";
import { login } from "../../shopify.server";
import styles from "./styles.module.css";

export const loader = async ({ request }) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <p className={styles.eyebrow}>Wishlist</p>
        <h1 className={styles.heading}>Turn wishlists into sales</h1>
        <p className={styles.text}>
          Let customers save their favorite products and come back to buy
          them — with a Pro membership that rewards your best shoppers with
          10% off and free shipping.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" placeholder="my-shop-domain.myshopify.com" />
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <span className={styles.checkIcon}>&#10003;</span>
            <div>
              <strong>One-click wishlist button</strong>
              <p>Customers save products with a heart icon right on your product pages.</p>
            </div>
          </li>
          <li>
            <span className={styles.checkIcon}>&#10003;</span>
            <div>
              <strong>Wishlist Pro membership</strong>
              <p>A real, paid membership — 10% off and free shipping for 30 days.</p>
            </div>
          </li>
          <li>
            <span className={styles.checkIcon}>&#10003;</span>
            <div>
              <strong>No setup headaches</strong>
              <p>Add the theme block, set your price, and you&apos;re live.</p>
            </div>
          </li>
        </ul>
      </div>
    </div>
  );
}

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
        <div className={styles.badges}>
          <div className={`${styles.badge} ${styles.badgeFloat1}`}>
            <svg
              className={styles.badgeIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L4 3a1 1 0 0 0-1 1l.24 5.59a2 2 0 0 0 .59 1.41l9.58 9.59a2 2 0 0 0 2.83 0l4.35-4.35a2 2 0 0 0 0-2.83Z" />
              <circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" stroke="none" />
            </svg>
            <div>
              <strong>10% OFF</strong>
              <span>every order, automatically</span>
            </div>
          </div>
          <div className={`${styles.badge} ${styles.badgeFloat2}`}>
            <svg
              className={styles.badgeIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <rect x="1" y="7" width="14" height="10" rx="1.5" />
              <path d="M15 10h3.5L21 13.5V17h-6z" />
              <circle cx="6" cy="19" r="1.6" fill="currentColor" stroke="none" />
              <circle cx="17.5" cy="19" r="1.6" fill="currentColor" stroke="none" />
            </svg>
            <div>
              <strong>Free shipping</strong>
              <span>on every Pro order</span>
            </div>
          </div>
        </div>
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

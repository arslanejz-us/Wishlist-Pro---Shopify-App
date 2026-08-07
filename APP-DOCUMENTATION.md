# Whishlist Inspire — Product Documentation
_Last updated: 2026-08-03_

Ye document is app me abhi tak jo bhi features banaye gaye hain, un sab ki poori tafseel (detail) deta hai — kya bana, kyun bana, kaise kaam karta hai, kaunsi files involved hain, aur use/test kaise karna hai.

---

## 1. Overview — Ab tak kya bana

Is session me do bade features implement kiye gaye hain:

1. **Pricing Page (Admin)** — App ke admin panel me ek "Pricing" page jahan shop apna plan (name, price, billing interval, features) save/edit kar sakti hai, aur wo data page reload hone par prefill (pehle se bhara hua) aata hai.
2. **Add to Wishlist (Storefront)** — Product page par ek button jisse customer product ko apni wishlist me add/remove kar sake. Logged-in customer ka data app ke database me save hota hai, guest (bina login) customer ka data browser me (localStorage) save hota hai.

Dono features isi app (`whishlist-inspire`) ke andar bane hain — koi external service ya alag project use nahi hua.

---

## 2. Feature 1 — Pricing Page (Admin)

### 2.1 Kya karta hai
Admin panel me **Pricing** tab par ek form hai jisme ye fields hain:

| Field | Type | Kya hai |
|---|---|---|
| Plan name | Text | Plan ka naam (jaise "Pro") |
| Price | Money field | Plan ki price (shop ki currency ke sath) |
| Billing interval | Dropdown | Monthly ya Annual |
| Features / Other options | Text area | Plan ke features, ek line ek feature |

**Flow:**
- Jab page khulta hai → us shop ka pehle se saved plan database se fetch ho kar form me automatically bhar jata hai (prefill).
- Merchant values change kar ke **Save** dabata hai → data database me save/update ho jata hai.
- Agar shop ka pehle se koi record nahi hai (pehli dafa save kar rahe hain) → naya record create ho jata hai.
- Agar pehle se record hai → wahi record update ho jata hai (dobara naya record nahi banta).
- Save hone ke baad ek toast message ("Pricing plan saved") dikhta hai.

### 2.2 Data kahan save hota hai
`PricingPlan` naam ka database table (Prisma model), jisme har shop ka **sirf ek** record hota hai (`shop` field unique hai).

```
PricingPlan {
  id         (unique id)
  shop       (kis store ka hai — unique)
  planName
  price
  interval   (MONTHLY / ANNUAL)
  features
  updatedAt  (last update time)
}
```

### 2.3 Involved Files
| File | Kaam |
|---|---|
| `prisma/schema.prisma` | `PricingPlan` model define karta hai |
| `app/routes/app.pricing.jsx` | Poora page — form dikhana, save karna, prefill karna, sab isi ek file me |
| `app/db.server.js` | Database connection (pehle se maujood tha, reuse kiya) |

### 2.4 Ye Technical Kaise Kaam Karta Hai
- **Loader** (jab page load hota hai): current shop ka `PricingPlan` record database se dhundta hai aur form ko wahi values de deta hai.
- **Action** (jab Save button dabate hain): form ka data leta hai aur database me "upsert" karta hai (upsert = agar record hai to update, nahi hai to create).
- Frontend par React `useState` se form ki values track hoti hain, aur Save par `fetcher.submit()` se backend ko bheja jata hai.

### 2.5 Limitation (Abhi kya nahi hua)
- Ye data sirf **admin panel** tak hai — abhi storefront (customer-facing store) par kahin display nahi hota. Agar storefront par bhi dikhana ho to alag se kaam karna hoga (jaisa Feature 2 me wishlist button ke liye kiya).
- Ye Shopify ke real **Billing API** se connected nahi hai (yani ye asal me merchant se paise nahi charge karta) — filhal ye sirf "dummy"/settings-storage tarah kaam kar raha hai, jaisa aap ne khud confirm kiya tha.

---

## 3. Feature 2 — Add to Wishlist (Storefront)

### 3.1 Kya karta hai
Product page par ek "♡ Add to Wishlist" button hota hai. Click karne par:

- Agar customer **login** hai → uska wishlist app ke database me save hota hai (jo kisi bhi device/browser se login karne par wapis mil jayega).
- Agar customer **guest** hai (login nahi hai) → wishlist sirf usi browser me `localStorage` me save hoti hai (dusre device/browser par nahi dikhegi).
- Dobara click karne se product wishlist se **remove** ho jata hai (toggle button hai — heart bhara/khaali hota hai).

### 3.2 Ye 3 hisson me bana hai

#### A) Database (Data Storage)
`WishlistItem` naam ka table, jisme har row ek "is customer ne is product ko wishlist me add kiya" ko represent karti hai:

```
WishlistItem {
  id
  shop         (kis store ka hai)
  customerId   (kis customer ne add kiya)
  productId    (konsa product)
  createdAt
}
```
Ek customer ek product ko sirf ek dafa list me rakh sakta hai (duplicate nahi banta — `shop + customerId + productId` mil kar unique hai).

#### B) Backend API (App Proxy)
Storefront ka JavaScript humari app se baat karne ke liye `/apps/wishlist` URL use karta hai:

- **GET `/apps/wishlist`** → logged-in customer ki poori wishlist (product IDs) wapis deta hai.
- **POST `/apps/wishlist`** → ek product ko wishlist me add/remove (toggle) karta hai.

Ye "App Proxy" ke zariye kaam karta hai — matlab jab customer storefront par `/apps/wishlist` par request bhejta hai, Shopify khud us request ko verify (secure signature check) kar ke, customer ki login-ID (`logged_in_customer_id`) attach kar ke humari app tak forward karta hai. Isi wajah se customer ID ko spoof/fake nahi kiya ja sakta — security Shopify khud handle karta hai.

**File:** `app/routes/apps.wishlist.jsx`

**Config:** `shopify.app.wishlist.toml` me `[app_proxy]` section add kiya gaya hai jo bataata hai ke storefront ka `/apps/wishlist` humari app ke is route tak pohanche.

#### C) Storefront Button (Theme App Extension)
Ye wo hissa hai jo customer ko actually dikhta hai. Ye ek "Theme App Extension" hai jo merchant apne theme customizer se product page par manually add karta hai (Shopify ka standard/safe tareeqa — har theme ka layout alag hota hai isliye app khud-ba-khud kahin bhi inject nahi ho sakta).

**Folder:** `extensions/wishlist-button/`

| File | Kaam |
|---|---|
| `shopify.extension.toml` | Extension ka config (type = theme) |
| `blocks/wishlist-button.liquid` | Button ka HTML/Liquid — product ID, customer ID, shop domain sab isi me set hote hain |
| `assets/wishlist.js` | Button ki logic — click par API call, guest ke liye localStorage, heart icon/label update karna |
| `assets/wishlist.css` | Button ki styling |

### 3.3 Poora Flow (Step by step)

**Guest customer (login nahi):**
1. Product page load hota hai → button JS check karta hai ke customer login nahi hai.
2. Browser ke `localStorage` me dekhta hai ke ye product pehle se wishlist me hai ya nahi → button ka state (bhara/khaali heart) set karta hai.
3. Click karne par → `localStorage` me hi add/remove kar deta hai.

**Logged-in customer:**
1. Product page load hota hai → button JS `/apps/wishlist` ko GET request bhejta hai.
2. Server (humari app) database se us customer ki wishlist nikal kar deta hai.
3. Button ka state set hota hai.
4. Click karne par → `/apps/wishlist` ko POST request jati hai → server database me add/remove kar ke response deta hai → button update ho jata hai.

### 3.4 Product page par button kaise dikhega (Zaroori — Manual Step)
Ye button **automatically** kisi bhi product page par nahi aata. Merchant ko **ek dafa** ye steps karne honge:

1. Shopify Admin → **Online Store → Themes**
2. Live/current theme par **Customize** click karein
3. Top dropdown se **Products → Default product** template select karein
4. Add to Cart button ke aas paas **"Add block"** (+ icon) click karein
5. **Apps** category me se **"Wishlist button"** select karein
6. Position set kar ke **Save** karein

Iske baad ye button us theme ke **har** product page par apne aap dikhega (kyunke ab wo product template ka permanent hissa ban gaya).

### 3.5 Abhi Kya Baaki / Test Nahi Hua
- Dev store **password-protected** hai, isliye dev server pura start nahi ho paya (CLI ko store password interactively chahiye hota hai). Isliye button ko theme customizer me actually add kar ke live test **abhi tak nahi kiya gaya** — sirf code level pe poora bana hai.
- Test karne ke liye aapko khud apne terminal me `npm run dev` chala kar store password enter karna hoga, phir upar diye steps se button add karna hoga.
- "My Wishlist" page (jahan customer apni poori saved list dekh sake) **abhi nahi bana** — sirf add/remove button bana hai. Agar chahiye to alag se bata dijiye.

---

## 4. Sab Files Ek Nazar Me

| File | Naya/Edit | Kaam |
|---|---|---|
| `prisma/schema.prisma` | Edit | `PricingPlan` + `WishlistItem` models add kiye |
| `prisma/migrations/...add_pricing_plan/` | Naya | Pricing table ki DB migration |
| `prisma/migrations/...add_wishlist_item/` | Naya | Wishlist table ki DB migration |
| `app/routes/app.pricing.jsx` | Edit | Pricing admin page (poora form + save/load logic) |
| `app/routes/apps.wishlist.jsx` | Naya | Wishlist API (App Proxy backend) |
| `shopify.app.wishlist.toml` | Edit | `[app_proxy]` config add ki |
| `extensions/wishlist-button/shopify.extension.toml` | Naya | Theme extension config |
| `extensions/wishlist-button/blocks/wishlist-button.liquid` | Naya | Button ka HTML |
| `extensions/wishlist-button/assets/wishlist.js` | Naya | Button ki logic (JS) |
| `extensions/wishlist-button/assets/wishlist.css` | Naya | Button ki styling |

---

## 5. Aage Kya Ho Sakta Hai (Suggestions)

- **My Wishlist page** — customer apni saari saved products ek jagah dekh sake (storefront par ek page ya section).
- **Guest → Login sync** — jab guest customer login karta hai, uski localStorage wishlist ko automatically DB me merge/save kar dena.
- **Pricing plan ko storefront par dikhana** — agar merchant chahe to plan details (jo admin panel me save hoti hain) store ke kisi page par bhi show ho sakti hain.
- **Real Shopify Billing API integration** — agar app se merchants se asal me subscription charge karna ho.

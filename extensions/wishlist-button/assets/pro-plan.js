(function () {
  function formatPriceParts(price, interval) {
    var amount = Number(price || 0).toFixed(2);
    var suffix = interval === "ANNUAL" ? "/year" : "/month";
    return { amount: "$" + amount, suffix: suffix };
  }

  function renderPlan(root, plan) {
    var container = root.querySelector("[data-wishlist-plan]");
    var button = root.querySelector("[data-wishlist-pro-button]");

    root.dataset.wishlistVariantId = plan.variantId || "";

    if (button) {
      if (plan.variantId) {
        button.textContent = button.dataset.label;
        button.disabled = false;
      } else {
        button.textContent = "Membership not available yet";
        button.disabled = true;
      }
    }

    if (!container) return;

    var planName = plan.planName || "Wishlist Pro";
    var price = formatPriceParts(plan.price, plan.interval);
    var featureItems = (plan.features || "")
      .split("\n")
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean);

    if (!featureItems.length) {
      featureItems = [
        "10% discount on every order",
        "Free shipping included",
        "Valid for 30 days",
      ];
    }

    var html = '<p class="wishlist-pro-card__plan-name">' + planName + "</p>";

    html +=
      '<p class="wishlist-pro-card__price">' +
      '<span class="wishlist-pro-card__price-amount">' + price.amount + "</span>" +
      '<span class="wishlist-pro-card__price-suffix">' + price.suffix + "</span>" +
      "</p>";

    html += '<div class="wishlist-pro-card__divider"></div>';

    if (featureItems.length) {
      html += '<ul class="wishlist-pro-card__checklist">';
      featureItems.forEach(function (feature) {
        html +=
          '<li class="wishlist-pro-card__check"><span class="wishlist-pro-card__check-icon">&#10003;</span>' +
          feature +
          "</li>";
      });
      html += "</ul>";
    }

    container.innerHTML = html;
  }

  function loadPlan(root) {
    fetch("/apps/wishlist/plan")
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (plan) {
        renderPlan(root, plan || {});
      })
      .catch(function () {
        renderPlan(root, {});
      });
  }

  function initUpgrade(root) {
    var button = root.querySelector("[data-wishlist-pro-button]");
    if (!button || button.dataset.wishlistReady) return;
    button.dataset.wishlistReady = "true";

    button.addEventListener("click", function () {
      var variantId = root.dataset.wishlistVariantId;
      if (button.disabled || !variantId) return;

      button.disabled = true;
      var originalText = button.textContent;
      button.textContent = "Redirecting…";

      fetch("/cart/add.js", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ id: Number(variantId), quantity: 1 }],
        }),
      })
        .then(function (response) {
          if (!response.ok) throw new Error("Failed to add membership to cart");
          window.location.href = "/checkout";
        })
        .catch(function (error) {
          console.error("Wishlist Pro checkout error", error);
          button.disabled = false;
          button.textContent = originalText;
        });
    });
  }

  function initAll(root) {
    (root || document).querySelectorAll("[data-wishlist-pro]").forEach(function (el) {
      loadPlan(el);
      initUpgrade(el);
    });
  }

  initAll();
  document.addEventListener("shopify:section:load", function (event) {
    initAll(event.target);
  });
})();

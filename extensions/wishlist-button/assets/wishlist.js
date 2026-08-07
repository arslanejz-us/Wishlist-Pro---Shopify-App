(function () {
  var STORAGE_PREFIX = "wishlist:";
  var HEART_FILLED = "♥";
  var HEART_EMPTY = "♡";

  function storageKey(shop) {
    return STORAGE_PREFIX + shop;
  }

  function readLocalWishlist(shop) {
    try {
      var raw = window.localStorage.getItem(storageKey(shop));
      return raw ? JSON.parse(raw) : [];
    } catch (error) {
      return [];
    }
  }

  function writeLocalWishlist(shop, productIds) {
    try {
      window.localStorage.setItem(storageKey(shop), JSON.stringify(productIds));
    } catch (error) {
      // localStorage unavailable (e.g. private mode) - ignore silently
    }
  }

  function toggleLocalWishlist(shop, productId) {
    var ids = readLocalWishlist(shop);
    var index = ids.indexOf(productId);
    var added;
    if (index === -1) {
      ids.push(productId);
      added = true;
    } else {
      ids.splice(index, 1);
      added = false;
    }
    writeLocalWishlist(shop, ids);
    return added;
  }

  function fetchServerWishlist() {
    return fetch("/apps/wishlist")
      .then(function (response) {
        return response.ok ? response.json() : { productIds: [] };
      })
      .then(function (data) {
        return data.productIds || [];
      })
      .catch(function () {
        return [];
      });
  }

  function toggleServerWishlist(productId) {
    return fetch("/apps/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: productId }),
    }).then(function (response) {
      if (!response.ok) {
        throw new Error("Failed to update wishlist");
      }
      return response.json();
    }).then(function (data) {
      return data.added;
    });
  }

  function setButtonState(button, inWishlist) {
    button.setAttribute("aria-pressed", String(inWishlist));
    var icon = button.querySelector("[data-wishlist-icon]");
    if (icon) {
      icon.textContent = inWishlist ? HEART_FILLED : HEART_EMPTY;
    }
    var label = button.querySelector("[data-wishlist-label]");
    if (label) {
      label.textContent = inWishlist
        ? button.dataset.removeLabel
        : button.dataset.addLabel;
    }
  }

  function initButton(button) {
    if (button.dataset.wishlistReady) return;
    button.dataset.wishlistReady = "true";

    var productId = button.dataset.productId;
    var shop = button.dataset.shop;
    var customerId = button.dataset.customerId;

    var statePromise = customerId
      ? fetchServerWishlist()
      : Promise.resolve(readLocalWishlist(shop));

    statePromise.then(function (ids) {
      setButtonState(button, ids.indexOf(productId) !== -1);
    });

    button.addEventListener("click", function () {
      button.disabled = true;
      var togglePromise = customerId
        ? toggleServerWishlist(productId)
        : Promise.resolve(toggleLocalWishlist(shop, productId));

      togglePromise
        .then(function (added) {
          setButtonState(button, added);
        })
        .catch(function (error) {
          console.error("Wishlist error", error);
        })
        .finally(function () {
          button.disabled = false;
        });
    });
  }

  function initAll(root) {
    (root || document)
      .querySelectorAll("[data-wishlist-button]")
      .forEach(initButton);
  }

  initAll();
  document.addEventListener("shopify:section:load", function (event) {
    initAll(event.target);
  });
})();

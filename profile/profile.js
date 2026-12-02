import { getFavorites, removeFromFavorites } from "../api/favorites.js";
import { getProductById } from "../api/products.js";
import {
  getCurrentUser,
  updateUser,
  changePassword,
  deleteProfile,
  checkout,
} from "../api/users.js";
import {
  initHeader,
  showNotification,
  setUserAvatar,
} from "../header/header.js";
import {
  currentCart,
  addToCart,
  removeFromCart,
  editQuantity,
} from "../api/cart.js";

async function loadHeader() {
  const mount = document.querySelector("[data-header]");
  if (!mount) return;
  try {
    const response = await fetch("../header/header.xml");
    if (!response.ok) throw new Error("Header could not be loaded.");
    mount.innerHTML = await response.text();
    initHeader();
  } catch (error) {
    console.error(error);
  }
}

await loadHeader();

const accessToken = localStorage.getItem("accessToken");
if (!accessToken) {
  window.location.replace("./login/login.html#login");
}

const views = document.querySelectorAll("[data-profile-view]");
const navButtons = document.querySelectorAll("[data-profile-nav]");
const sidebarAvatar = document.querySelector("[data-profile-avatar]");
const sidebarName = document.querySelector("[data-profile-name]");
const sidebarEmail = document.querySelector("[data-profile-email]");
const profilePictureInitials = document.querySelector(
  "[data-profile-picture-initials]",
);
const profilePictureImage = document.querySelector(
  "[data-profile-picture-image]",
);
const profilePictureUrlInput = document.querySelector(
  "[data-profile-picture-url]",
);
const profileForm = document.querySelector("[data-profile-form]");
const firstNameInput = document.querySelector("[data-profile-first-name]");
const lastNameInput = document.querySelector("[data-profile-last-name]");
const emailInput = document.querySelector("[data-profile-email-input]");
const birthDateInput = document.querySelector("[data-profile-birth-date]");
const phoneInput = document.querySelector("[data-profile-phone]");
const addressInput = document.querySelector("[data-profile-address]");
const discardButton = document.querySelector("[data-profile-discard]");
const logoutButton = document.querySelector("[data-profile-logout]");
const toast = document.querySelector("[data-profile-toast]");
const toastMessage = document.querySelector("[data-profile-toast-message]");

const cartView = document.querySelector('[data-profile-view="cart"]');
const cartSubtitle = cartView?.querySelector("[data-cart-subtitle]");
const cartEmpty = cartView?.querySelector("[data-cart-empty]");
const cartFilled = cartView?.querySelector("[data-cart-filled]");
const cartList = cartView?.querySelector("[data-cart-list]");
const clearCartButton = cartView?.querySelector("[data-clear-cart]");
const cartSubtotalLabel = cartView?.querySelector("[data-cart-subtotal-label]");
const cartSubtotal = cartView?.querySelector("[data-cart-subtotal]");
const cartTotal = cartView?.querySelector("[data-cart-total]");
const checkoutButton = cartView?.querySelector("[data-checkout]");

const favoritesSubtitle = document.querySelector("[data-favorites-subtitle]");
const favoritesEmpty = document.querySelector("[data-favorites-empty]");
const favoritesGrid = document.querySelector("[data-favorites-grid]");
const clearFavoritesButton = document.querySelector("[data-clear-favorites]");
const favoritesLoadMoreButton = document.querySelector(
  "[data-favorites-load-more]",
);

const changePasswordForm = document.querySelector(
  "[data-change-password-form]",
);
const currentPasswordInput = document.querySelector("[data-current-password]");
const newPasswordInput = document.querySelector("[data-new-password]");
const confirmNewPasswordInput = document.querySelector(
  "[data-confirm-new-password]",
);
const deleteAccountButton = document.querySelector("[data-delete-account]");
const deleteAccountModal = document.querySelector(
  "[data-delete-account-modal]",
);
const deleteAccountCancel = document.querySelector(
  "[data-delete-account-cancel]",
);
const deleteAccountClose = document.querySelector(
  "[data-delete-account-close]",
);
const deleteAccountConfirm = document.querySelector(
  "[data-delete-account-confirm]",
);

let initialProfileState = {
  firstName: "",
  lastName: "",
  email: "",
  birthDate: "",
  phone: "",
  address: "",
  pictureUrl: "",
};

let profileLoaded = false;
let profileBusy = false;
let passwordBusy = false;
let deletingAccount = false;
let cartItems = [];
let cartBusy = false;
let cartLoading = false;
let cartLoaded = false;
let cartLoadVersion = 0;

let favoriteItems = [];
const favoritesPageSize = 10;
let favoritesVisibleCount = favoritesPageSize;
let favoritesBusy = false;
let favoritesLoadVersion = 0;

const updatedRatings = new Map();
const ratingRequests = new Map();
const pendingFavoriteCart = new Set();
let toastTimer;

const allowedViews = ["profile", "cart", "favorites", "settings"];

function getRequestedView() {
  const hash = window.location.hash.replace("#", "");
  return allowedViews.includes(hash) ? hash : "profile";
}

function showView(viewName, updateHash = true) {
  const validView = allowedViews.includes(viewName) ? viewName : "profile";
  views.forEach((view) => {
    view.classList.toggle("is-active", view.dataset.profileView === validView);
  });
  navButtons.forEach((button) => {
    button.classList.toggle(
      "is-active",
      button.dataset.profileNav === validView,
    );
  });
  if (updateHash) history.replaceState(null, "", `#${validView}`);
  if (validView === "profile" && !profileLoaded && !profileBusy) loadProfile();
  if (validView === "cart") loadCart();
  if (validView === "favorites") loadFavorites();
}

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    showView(button.dataset.profileNav);
  });
});

window.addEventListener("hashchange", () => {
  showView(getRequestedView(), false);
});

async function loadProfile() {
  if (profileBusy || deletingAccount) return;
  profileBusy = true;
  setProfileControls(true);
  try {
    const response = await getCurrentUser();
    const user = response?.data ?? response;
    if (!user || typeof user !== "object" || user.id == null) {
      throw new Error("Invalid user response.");
    }
    initialProfileState = mapUserToProfile(user);
    profileLoaded = true;
    populateProfile(initialProfileState);
  } catch (error) {
    showToast(
      error.message || "Could not load profile. Reopen Profile to retry.",
      "error",
    );
    if (error.status === 401) {
      clearSession();
      window.location.replace("./login/login.html#login");
    }
  } finally {
    profileBusy = false;
    setProfileControls(!profileLoaded);
    updateDiscardState();
  }
}

function mapUserToProfile(user) {
  return {
    firstName: String(user.firstName ?? ""),
    lastName: String(user.lastName ?? ""),
    email: String(user.email ?? ""),
    birthDate: String(user.details?.dob ?? "").slice(0, 10),
    phone: String(user.details?.phoneNumber ?? ""),
    address: String(user.details?.address ?? ""),
    pictureUrl: String(user.details?.pictureUrl ?? ""),
  };
}

function setProfileControls(disabled) {
  profileForm
    ?.querySelectorAll("input, button, select, textarea")
    .forEach((element) => {
      element.disabled = disabled;
    });
  profileForm?.setAttribute("aria-busy", String(profileBusy));
  if (!disabled) updateDiscardState();
}

profileForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!profileLoaded || profileBusy || deletingAccount) return;
  const nextProfile = getCurrentProfileFormState();
  profileBusy = true;
  setProfileControls(true);
  try {
    await updateUser({
      firstName: nextProfile.firstName,
      lastName: nextProfile.lastName,
      email: nextProfile.email,
      phoneNumber: nextProfile.phone || undefined,
      address: nextProfile.address || undefined,
      pictureUrl: nextProfile.pictureUrl,
      dateOfBirth: nextProfile.birthDate
        ? `${nextProfile.birthDate}T00:00:00.000Z`
        : null,
    });
    initialProfileState = { ...nextProfile };
    populateProfile(initialProfileState);
    try {
      const response = await getCurrentUser();
      const user = response?.data ?? response;
      if (!user || typeof user !== "object" || user.id == null) {
        throw new Error("Invalid user response.");
      }
      initialProfileState = mapUserToProfile(user);
      populateProfile(initialProfileState);
      showToast("Profile changes saved.");
    } catch (error) {
      console.error("Could not reload saved profile:", error);
      showToast("Profile saved. Could not reload the latest profile.");
    }
    document.dispatchEvent(
      new CustomEvent("profile:updated", {
        detail: { ...initialProfileState },
      }),
    );
  } catch (error) {
    showToast(error.message || "Could not save profile.", "error");
  } finally {
    profileBusy = false;
    setProfileControls(false);
  }
});

profilePictureUrlInput?.addEventListener("input", () => {
  updatePicturePreview(profilePictureUrlInput.value.trim());
  updateDiscardState();
});
profileForm?.addEventListener("input", updateDiscardState);
profileForm?.addEventListener("change", updateDiscardState);

discardButton?.addEventListener("click", () => {
  if (profileBusy) return;
  populateProfile(initialProfileState);
  updateDiscardState();
});

function populateProfile(data) {
  const initials = createInitials(data.firstName, data.lastName);
  firstNameInput.value = data.firstName;
  lastNameInput.value = data.lastName;
  emailInput.value = data.email;
  birthDateInput.value = data.birthDate;
  phoneInput.value = data.phone;
  addressInput.value = data.address;
  profilePictureUrlInput.value = data.pictureUrl;
  setUserAvatar(sidebarAvatar, initials, data.pictureUrl);
  profilePictureInitials.textContent = initials;
  sidebarName.textContent =
    `${data.firstName} ${data.lastName}`.trim() || "User";
  sidebarEmail.textContent = data.email;
  updatePicturePreview(data.pictureUrl);
}

function getCurrentProfileFormState() {
  return {
    firstName: firstNameInput.value.trim(),
    lastName: lastNameInput.value.trim(),
    email: emailInput.value.trim(),
    birthDate: birthDateInput.value,
    phone: phoneInput.value.trim(),
    address: addressInput.value.trim(),
    pictureUrl: profilePictureUrlInput.value.trim(),
  };
}

function updateDiscardState() {
  const dirty =
    profileLoaded &&
    JSON.stringify(getCurrentProfileFormState()) !==
      JSON.stringify(initialProfileState);
  if (discardButton) discardButton.disabled = profileBusy || !dirty;
  const unsavedTag = document.querySelector("[data-profile-unsaved]");
  if (unsavedTag) unsavedTag.hidden = !dirty;
}

function updatePicturePreview(url) {
  if (!url) {
    profilePictureImage.onload = null;
    profilePictureImage.onerror = null;
    profilePictureImage.hidden = true;
    profilePictureImage.removeAttribute("src");
    profilePictureInitials.hidden = false;
    return;
  }
  profilePictureImage.onload = () => {
    profilePictureImage.hidden = false;
    profilePictureInitials.hidden = true;
  };
  profilePictureImage.onerror = () => {
    profilePictureImage.hidden = true;
    profilePictureInitials.hidden = false;
  };
  profilePictureImage.src = url;
}

async function loadCart() {
  const version = ++cartLoadVersion;
  cartLoading = true;
  cartLoaded = false;
  cartSubtitle.textContent = "Loading cart…";
  cartEmpty.hidden = true;
  cartFilled.hidden = true;
  clearCartButton.hidden = true;
  setCartBusy(cartBusy);
  try {
    const items = [];
    const seenIds = new Set();
    let page = 1;
    let data;
    do {
      const response = await currentCart(20, page);
      data = response?.data ?? response;
      if (!Array.isArray(data?.items)) {
        throw new Error("Invalid cart response.");
      }
      let added = 0;
      for (const item of data.items) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        items.push(item);
        added++;
      }
      if (data.hasMore && !added) {
        throw new Error("Could not load the remaining cart items.");
      }
      page++;
    } while (data.hasMore);
    if (version !== cartLoadVersion) return;
    cartItems = items;
    cartLoaded = true;
    renderCart();
  } catch (error) {
    if (version !== cartLoadVersion) return;
    cartSubtitle.textContent = "Unable to load cart. Reopen Cart to retry.";
    showToast(error.message || "Could not load cart.", "error");
  } finally {
    if (version === cartLoadVersion) {
      cartLoading = false;
      setCartBusy(cartBusy);
    }
  }
}

function setCartBusy(busy) {
  cartBusy = busy;
  cartList.querySelectorAll("button").forEach((button) => {
    button.disabled = busy || cartLoading || deletingAccount;
  });
  clearCartButton.disabled =
    busy || cartLoading || deletingAccount || !cartItems.length;
  if (checkoutButton) {
    checkoutButton.disabled =
      busy ||
      cartLoading ||
      !cartLoaded ||
      deletingAccount ||
      pendingFavoriteCart.size > 0 ||
      !cartItems.length;
  }
}

async function updateCart(action, message) {
  if (cartBusy || cartLoading || deletingAccount) return;
  setCartBusy(true);
  try {
    await action();
    document.dispatchEvent(new CustomEvent("cart:updated"));
    showToast(message);
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    await loadCart();
    setCartBusy(false);
  }
}

function renderCart() {
  const count = cartItems.reduce(
    (sum, item) => sum + Number(item.quantity || 1),
    0,
  );
  cartSubtitle.textContent = `${count} ${count === 1 ? "item" : "items"} in your cart`;
  cartSubtotalLabel.textContent = `Subtotal (${count} ${count === 1 ? "item" : "items"})`;
  if (!cartItems.length) {
    cartList.replaceChildren();
    cartSubtotal.textContent = formatPrice(0);
    cartTotal.textContent = formatPrice(0);
    cartEmpty.hidden = false;
    cartFilled.hidden = true;
    clearCartButton.hidden = true;
    return;
  }
  cartEmpty.hidden = true;
  cartFilled.hidden = false;
  clearCartButton.hidden = false;
  cartList.innerHTML = cartItems.map(createCartItemMarkup).join("");
  const subtotalValue = cartItems.reduce((sum, item) => {
    const totalPrice =
      item.totalPrice ?? Number(item.price || 0) * Number(item.quantity || 1);
    return sum + Number(totalPrice);
  }, 0);
  cartSubtotal.textContent = formatPrice(subtotalValue);
  cartTotal.textContent = formatPrice(subtotalValue);
  cartList.querySelectorAll("[data-cart-minus]").forEach((button) => {
    button.addEventListener("click", () => {
      changeCartQuantity(Number(button.dataset.cartMinus), -1);
    });
  });
  cartList.querySelectorAll("[data-cart-plus]").forEach((button) => {
    button.addEventListener("click", () => {
      changeCartQuantity(Number(button.dataset.cartPlus), 1);
    });
  });
  cartList.querySelectorAll("[data-cart-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      removeCartItem(Number(button.dataset.cartRemove));
    });
  });
}

function createCartItemMarkup(item, index) {
  const title = escapeHtml(item.product?.name || "Product");
  const brand = escapeHtml(item.product?.brand || "");
  const image = escapeHtml(item.product?.imageUrl || "");
  const price = Number(item.price || 0);
  const quantity = Number(item.quantity || 1);
  const totalPrice = item.totalPrice ?? price * quantity;
  return `
    <article class="cart-item">
      <div class="cart-item__image">
        ${
          image
            ? `<img src="${image}" alt="${title}" />`
            : "<span>No image</span>"
        }
      </div>
      <div class="cart-item__info">
        <h3>${title}</h3>
        <p>${brand}</p>
      </div>
      <div class="cart-item__unit-price">${formatPrice(price)}</div>
      <div class="cart-item__quantity">
        <button type="button" data-cart-minus="${index}"
          aria-label="Decrease quantity">−</button>
        <span>${quantity}</span>
        <button type="button" data-cart-plus="${index}"
          aria-label="Increase quantity">+</button>
      </div>
      <strong class="cart-item__total">${formatPrice(totalPrice)}</strong>
      <button class="cart-item__remove" type="button"
        data-cart-remove="${index}" aria-label="Remove item">×</button>
    </article>
  `;
}

function refreshCartTotals() {
  const count = cartItems.reduce(
    (sum, item) => sum + Number(item.quantity || 1),
    0,
  );
  const subtotal = cartItems.reduce(
    (sum, item) =>
      sum +
      Number(
        item.totalPrice ?? Number(item.price || 0) * Number(item.quantity || 1),
      ),
    0,
  );
  cartSubtitle.textContent = `${count} ${count === 1 ? "item" : "items"} in your cart`;
  cartSubtotalLabel.textContent = `Subtotal (${count} ${count === 1 ? "item" : "items"})`;
  cartSubtotal.textContent = formatPrice(subtotal);
  cartTotal.textContent = formatPrice(subtotal);
}

async function changeCartQuantity(index, amount) {
  const item = cartItems[index];
  if (!item || cartBusy || cartLoading || deletingAccount) return;
  const nextQuantity = Number(item.quantity) + amount;
  if (nextQuantity <= 0) {
    removeCartItem(index);
    return;
  }
  const stock = Number(item.product?.stock);
  if (
    amount > 0 &&
    item.product?.stock != null &&
    Number.isFinite(stock) &&
    nextQuantity > stock
  ) {
    showNotification("Insufficient stock.", "error");
    return;
  }
  setCartBusy(true);
  try {
    await editQuantity(Number(item.id), nextQuantity);
    item.quantity = nextQuantity;
    item.totalPrice = Number(item.price || 0) * nextQuantity;
    const row = cartList
      .querySelector(`[data-cart-plus="${index}"]`)
      ?.closest(".cart-item");
    if (row) {
      row.querySelector(".cart-item__quantity span").textContent = nextQuantity;
      row.querySelector(".cart-item__total").textContent = formatPrice(
        item.totalPrice,
      );
    }
    refreshCartTotals();
    document.dispatchEvent(new CustomEvent("cart:updated"));
  } catch (error) {
    showNotification(error.message || "Could not change quantity.", "error");
  } finally {
    setCartBusy(false);
  }
}

function removeCartItem(index) {
  const item = cartItems[index];
  if (!item || cartBusy || cartLoading || deletingAccount) return;
  updateCart(
    () => removeFromCart(Number(item.product.id)),
    "Product removed from cart.",
  );
}

clearCartButton?.addEventListener("click", () => {
  const items = [...cartItems];
  updateCart(async () => {
    for (const item of items) {
      await removeFromCart(Number(item.product.id));
    }
  }, "Item removed from cart.");
});

document.addEventListener("cart:updated", () => {
  if (getRequestedView() === "cart" && !cartBusy && !cartLoading) {
    loadCart();
  }
});

checkoutButton?.addEventListener("click", async () => {
  if (
    cartBusy ||
    cartLoading ||
    !cartLoaded ||
    deletingAccount ||
    pendingFavoriteCart.size > 0 ||
    !cartItems.length
  )
    return;
  setCartBusy(true);
  try {
    await checkout();
    document.dispatchEvent(new CustomEvent("cart:updated"));
    showToast("Checkout successfully!");
  } catch (error) {
    showToast(error.message || "Checkout failed.", "error");
  } finally {
    await loadCart();
    setCartBusy(false);
  }
});

async function loadFavorites(resetVisible = true) {
  if (resetVisible) favoritesVisibleCount = favoritesPageSize;
  favoritesLoadMoreButton.hidden = true;
  const version = ++favoritesLoadVersion;
  favoritesSubtitle.textContent = "Loading favorites…";
  favoritesEmpty.hidden = true;
  favoritesGrid.hidden = true;
  clearFavoritesButton.hidden = true;
  try {
    const items = [];
    const seenIds = new Set();
    let page = 1;
    let data;
    do {
      data = await getFavorites(20, page);
      if (!Array.isArray(data?.items)) {
        throw new Error("Invalid favorites response.");
      }
      let added = 0;
      for (const item of data.items) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        items.push(item);
        added++;
      }
      if (data.hasMore && !added) {
        throw new Error("Could not load the remaining favorites.");
      }
      page++;
    } while (data.hasMore);
    if (version !== favoritesLoadVersion) return false;
    favoriteItems = items;
    favoriteItems.forEach((item) => {
      const id = Number(item.id);
      if (updatedRatings.has(id)) {
        item.rating = updatedRatings.get(id);
      }
    });
    renderFavorites();
    return true;
  } catch (error) {
    if (version !== favoritesLoadVersion) return false;
    favoritesSubtitle.textContent =
      "Unable to load favorites. Reopen Favorites to retry.";
    showToast(error.message, "error");
    return false;
  }
}

document.addEventListener("reviews:updated", async (event) => {
  const productId = Number(event.detail?.productId);
  if (!Number.isSafeInteger(productId) || productId <= 0) return;
  const version = (ratingRequests.get(productId) || 0) + 1;
  ratingRequests.set(productId, version);
  let rating = event.detail?.rating;
  try {
    if (typeof rating !== "number" || !Number.isFinite(rating)) {
      const response = await getProductById(productId);
      const product = response?.data ?? response;
      if (product?.rating == null || !Number.isFinite(Number(product.rating))) {
        throw new Error("Invalid product rating.");
      }
      rating = Number(product.rating);
    }
    if (ratingRequests.get(productId) !== version) return;
    updatedRatings.set(productId, rating);
    const item = favoriteItems.find(
      (product) => Number(product.id) === productId,
    );
    if (item) item.rating = rating;
    favoritesGrid
      ?.querySelectorAll(`.favorite-card[data-product-id="${productId}"]`)
      .forEach((card) => {
        const element = card.querySelector(".favorite-card__rating");
        if (element) {
          element.innerHTML = createFavoriteRatingMarkup(rating);
        }
      });
  } catch (error) {
    console.error("Could not refresh favorite rating:", error);
  }
});

async function removeFavoriteItems(items) {
  if (favoritesBusy || deletingAccount || !items.length) return;
  favoritesBusy = true;
  favoritesLoadMoreButton.disabled = true;
  clearFavoritesButton.disabled = true;
  favoritesGrid.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  try {
    for (const item of items) {
      const productId = Number(item.id);
      await removeFromFavorites(productId);
      document.dispatchEvent(
        new CustomEvent("favorites:updated", {
          detail: { productId, isFavorite: false },
        }),
      );
    }
    showToast(
      items.length === 1 ? "Removed from favorites." : "Favorites cleared.",
    );
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    const loaded = await loadFavorites(false);
    favoritesBusy = false;
    clearFavoritesButton.disabled = false;
    if (loaded) renderFavorites();
  }
}

function renderFavorites() {
  const count = favoriteItems.length;
  favoritesSubtitle.textContent = `${count} ${count === 1 ? "item" : "items"} saved`;
  favoritesEmpty.hidden = count > 0;
  favoritesGrid.hidden = !count;
  clearFavoritesButton.hidden = !count;
  clearFavoritesButton.disabled = favoritesBusy || deletingAccount;
  favoritesLoadMoreButton.hidden = count <= favoritesVisibleCount;
  favoritesLoadMoreButton.disabled = favoritesBusy || deletingAccount;
  favoritesGrid.innerHTML = favoriteItems
    .slice(0, favoritesVisibleCount)
    .map(createFavoriteMarkup)
    .join("");

  favoritesGrid.querySelectorAll("[data-remove-favorite]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = favoriteItems[Number(button.dataset.removeFavorite)];
      if (item) removeFavoriteItems([item]);
    });
  });

  favoritesGrid
    .querySelectorAll("[data-favorite-add-cart]")
    .forEach((button) => {
      button.addEventListener("click", async () => {
        const item = favoriteItems[Number(button.dataset.favoriteAddCart)];
        const productId = Number(item?.id);
        if (
          !item ||
          button.disabled ||
          favoritesBusy ||
          cartBusy ||
          deletingAccount ||
          pendingFavoriteCart.has(productId)
        )
          return;
        pendingFavoriteCart.add(productId);
        button.disabled = true;
        setCartBusy(cartBusy);
        try {
          await addToCart(productId, 1);
          document.dispatchEvent(new CustomEvent("cart:updated"));
          showToast("Product added to cart.");
          if (getRequestedView() === "cart") await loadCart();
        } catch (error) {
          showToast(error.message, "error");
        } finally {
          pendingFavoriteCart.delete(productId);
          setCartBusy(cartBusy);
          favoritesGrid
            .querySelectorAll(
              `.favorite-card[data-product-id="${productId}"] [data-favorite-add-cart]`,
            )
            .forEach((currentButton) => {
              currentButton.disabled =
                favoritesBusy || deletingAccount || Number(item.stock) <= 0;
              currentButton.innerHTML = createFavoriteCartButtonContent(
                Number(item.stock) <= 0,
              );
            });
        }
      });
    });
}

function createFavoriteRatingMarkup(value) {
  const numericRating = Number(value);
  const rating = Number.isFinite(numericRating)
    ? Math.min(5, Math.max(0, numericRating))
    : 0;
  const filled = Math.round(rating);
  const stars = "★".repeat(filled) + "☆".repeat(5 - filled);
  return `
    <span aria-label="${rating} out of 5 stars">${stars}</span>
    <small>(${rating.toFixed(1)})</small>
  `;
}

function createFavoriteCartButtonContent(outOfStock, adding = false) {
  if (outOfStock) return "Out of stock";
  if (adding) return "Adding…";
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"
      viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      aria-hidden="true">
      <circle cx="9" cy="21" r="1"></circle>
      <circle cx="20" cy="21" r="1"></circle>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
    </svg>
    <span>Add to Cart</span>
  `;
}

function createFavoriteMarkup(item, index) {
  const productId = Number(item.id);
  const title = escapeHtml(item.name || "Product");
  const brand = escapeHtml(item.brand || "");
  const category = escapeHtml(item.category?.name || "");
  const image = escapeHtml(item.imageUrl || "");
  const stock = item.stock == null ? NaN : Number(item.stock);
  const outOfStock = Number.isFinite(stock) && stock <= 0;
  const lowStock = stock > 0 && stock < 10;
  const adding = pendingFavoriteCart.has(productId);
  const busy = favoritesBusy || deletingAccount;

  const productUrl = `/products/individual-products/individual-product.html?id=${productId}`;

  return `
    <article class="favorite-card" data-product-id="${productId}">
      ${
        outOfStock
          ? '<span class="favorite-card__badge favorite-card__badge--out">Out of Stock</span>'
          : lowStock
            ? '<span class="favorite-card__badge favorite-card__badge--low">Low Stock</span>'
            : ""
      }

      <button class="favorite-card__heart" type="button"
        data-remove-favorite="${index}"
        aria-label="Remove from favorites"
        ${busy ? "disabled" : ""}>♥</button>

      <div class="favorite-card__image">
        <a class="favorite-card__image-link"
          href="${productUrl}"
          aria-label="View ${title}">
          ${
            image
              ? `<img src="${image}" alt="${title}" loading="lazy" />`
              : "<span>No image</span>"
          }
        </a>
      </div>

      <p class="favorite-card__brand">${brand}</p>

      <h3>
        <a class="favorite-card__title-link"
          href="${productUrl}">${title}</a>
      </h3>

      ${
        item.model
          ? `<p class="favorite-card__model">Model: ${escapeHtml(item.model)}</p>`
          : ""
      }

      ${
        category
          ? `<span class="favorite-card__category">${category}</span>`
          : ""
      }

      <div class="favorite-card__rating">
        ${createFavoriteRatingMarkup(item.rating)}
      </div>

      <strong class="favorite-card__price">
        ${formatPrice(item.price)}
      </strong>

      <button class="favorite-card__add" type="button"
        data-favorite-add-cart="${index}"
        ${outOfStock || busy || adding ? "disabled" : ""}>
        ${createFavoriteCartButtonContent(outOfStock, adding)}
      </button>
    </article>
  `;
}

favoritesLoadMoreButton?.addEventListener("click", () => {
  if (favoritesBusy || deletingAccount) return;
  favoritesVisibleCount += favoritesPageSize;
  renderFavorites();
});

clearFavoritesButton?.addEventListener("click", () => {
  removeFavoriteItems([...favoriteItems]);
});

const passwordEyeOpen = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const passwordEyeClosed = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

changePasswordForm?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-password-visibility]");
  if (!button) return;
  const input = button
    .closest(".settings-password-input")
    ?.querySelector("input");
  if (!input) return;
  const currentlyVisible = input.type === "text";
  input.type = currentlyVisible ? "password" : "text";
  button.innerHTML = currentlyVisible ? passwordEyeOpen : passwordEyeClosed;
  button.setAttribute("aria-pressed", String(!currentlyVisible));
  const label =
    button.getAttribute("aria-label")?.replace(/^(Show|Hide) /, "") ||
    "password";
  button.setAttribute(
    "aria-label",
    `${currentlyVisible ? "Show" : "Hide"} ${label}`,
  );
});

changePasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (passwordBusy || deletingAccount) return;
  const currentPassword = currentPasswordInput.value;
  const newPassword = newPasswordInput.value;
  const confirmPassword = confirmNewPasswordInput.value;
  if (!currentPassword || !newPassword || !confirmPassword) {
    showToast("Please complete all password fields.", "error");
    return;
  }
  if (newPassword !== confirmPassword) {
    showToast("New passwords do not match.", "error");
    return;
  }
  const strongPassword =
    newPassword.length >= 8 &&
    /[A-Z]/.test(newPassword) &&
    /[a-z]/.test(newPassword) &&
    /\d/.test(newPassword) &&
    /[^A-Za-z0-9]/.test(newPassword);
  if (!strongPassword) {
    showToast(
      "Password must be 8+ characters and include uppercase, lowercase, number and special character.",
      "error",
    );
    return;
  }
  passwordBusy = true;
  changePasswordForm.setAttribute("aria-busy", "true");
  changePasswordForm.querySelectorAll("input, button").forEach((element) => {
    element.disabled = true;
  });
  try {
    await changePassword(currentPassword, newPassword);
    changePasswordForm.reset();
    changePasswordForm
      .querySelectorAll("[data-password-visibility]")
      .forEach((button) => {
        const input = button
          .closest(".settings-password-input")
          ?.querySelector("input");
        if (input) input.type = "password";
        button.innerHTML = passwordEyeOpen;
        button.setAttribute("aria-pressed", "false");
        button.setAttribute(
          "aria-label",
          button.getAttribute("aria-label").replace(/^Hide /, "Show "),
        );
      });
    showToast("Password changed successfully.");
  } catch (error) {
    showToast(error.message || "Could not change password.", "error");
  } finally {
    passwordBusy = false;
    changePasswordForm.setAttribute("aria-busy", "false");
    changePasswordForm.querySelectorAll("input, button").forEach((element) => {
      element.disabled = false;
    });
  }
});

function accountActionInProgress() {
  return (
    profileBusy ||
    passwordBusy ||
    cartBusy ||
    favoritesBusy ||
    pendingFavoriteCart.size > 0
  );
}

deleteAccountButton?.addEventListener("click", () => {
  if (deletingAccount || !deleteAccountModal || deleteAccountModal.open) return;

  if (accountActionInProgress()) {
    showToast("Please wait for the current action to finish.", "error");
    return;
  }

  deleteAccountModal.showModal();
  // Focus the safe action by default, rather than the destructive button.
  deleteAccountCancel?.focus();
});

function closeDeleteAccountModal() {
  if (!deletingAccount && deleteAccountModal?.open) {
    deleteAccountModal.close();
  }
}

deleteAccountCancel?.addEventListener("click", closeDeleteAccountModal);
deleteAccountClose?.addEventListener("click", closeDeleteAccountModal);

// Escape may close the modal, but cannot interrupt an active API request.
deleteAccountModal?.addEventListener("cancel", (event) => {
  if (deletingAccount) event.preventDefault();
});

deleteAccountConfirm?.addEventListener("click", async () => {
  if (deletingAccount || !deleteAccountModal?.open) return;

  if (accountActionInProgress()) {
    deleteAccountModal.close();
    showToast("Please wait for the current action to finish.", "error");
    return;
  }

  deletingAccount = true;
  deleteAccountButton.disabled = true;
  deleteAccountCancel.disabled = true;
  deleteAccountClose.disabled = true;
  deleteAccountConfirm.disabled = true;
  deleteAccountModal.setAttribute("aria-busy", "true");
  setProfileControls(true);
  setCartBusy(cartBusy);

  try {
    await deleteProfile();
    clearSession();
    window.location.replace("../index.html");
  } catch (error) {
    deletingAccount = false;
    deleteAccountButton.disabled = false;
    deleteAccountCancel.disabled = false;
    deleteAccountClose.disabled = false;
    deleteAccountConfirm.disabled = false;
    deleteAccountModal.setAttribute("aria-busy", "false");
    setProfileControls(!profileLoaded);
    setCartBusy(cartBusy);
    // Close first so the existing toast is visible above the page.
    deleteAccountModal.close();
    showToast(error.message || "Could not delete account.", "error");
  }
});

logoutButton?.addEventListener("click", () => {
  clearSession();
  window.location.replace("../index.html");
});

function clearSession() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("profileData");
}

function showToast(message, type = "success") {
  if (!toast || !toastMessage) return;
  window.clearTimeout(toastTimer);
  toast.classList.toggle("profile-toast--error", type === "error");
  toastMessage.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 3000);
}

function createInitials(firstName, lastName) {
  const first = String(firstName || "").trim();
  const last = String(lastName || "").trim();
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  return "U";
}

function formatPrice(value) {
  return `USD ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

populateProfile(initialProfileState);
setProfileControls(true);
if (accessToken) {
  const profileRequest = loadProfile();
  showView(getRequestedView(), false);
  await profileRequest;
}

if (birthDateInput) {
  const wrapper = birthDateInput.closest(".profile-input--date");
  if (wrapper) {
    const calendar = document.createElement("div");
    calendar.className = "profile-calendar";
    calendar.id = "profile-birth-calendar";
    calendar.hidden = true;
    calendar.setAttribute("role", "dialog");
    calendar.setAttribute("aria-label", "Choose date of birth");
    birthDateInput.hidden = true;

    const display = document.createElement("button");
    display.type = "button";
    display.className = "profile-date-display";
    display.setAttribute("aria-haspopup", "dialog");
    display.setAttribute("aria-controls", calendar.id);
    display.setAttribute("aria-expanded", "false");

    const dateText = document.createElement("span");
    const trailingIcon = wrapper.querySelector("svg").cloneNode(true);
    display.append(dateText, trailingIcon);
    wrapper.append(display, calendar);

    let view = "days";
    let cursor = new Date();

    function today() {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    function selectedDate() {
      const value = birthDateInput.value;
      if (!value) return null;
      const [year, month, day] = value.split("-").map(Number);
      return new Date(year, month - 1, day);
    }

    function dateValue(date) {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        "0",
      )}-${String(date.getDate()).padStart(2, "0")}`;
    }

    function syncDisplay() {
      const selected = selectedDate();
      dateText.textContent = selected
        ? `${String(selected.getDate()).padStart(2, "0")} ${selected.toLocaleDateString(
            "en",
            { month: "short" },
          )} ${selected.getFullYear()}`
        : "Select your birth date";
      display.classList.toggle("is-placeholder", !selected);
      display.disabled = birthDateInput.disabled;
      if (display.disabled) closeCalendar();
    }

    function closeCalendar() {
      calendar.hidden = true;
      display.setAttribute("aria-expanded", "false");
    }

    function rerender(focusLabel) {
      renderCalendar();
      if (focusLabel) {
        const target = [...calendar.querySelectorAll("button")].find(
          (button) =>
            button.getAttribute("aria-label") === focusLabel &&
            !button.disabled,
        );
        (target || calendar.querySelector("button:not(:disabled)"))?.focus();
      }
    }

    function makeButton(text, label, action, disabled = false) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.setAttribute("aria-label", label);
      button.disabled = disabled;
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!birthDateInput.disabled) action();
      });
      return button;
    }

    function renderCalendar() {
      calendar.replaceChildren();
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      const decade = Math.floor(year / 10) * 10;
      const limit = today();
      const selected = selectedDate();
      const header = document.createElement("div");
      header.className = "profile-calendar__header";
      const heading = document.createElement("div");
      heading.className = "profile-calendar__title";

      function arrow(text, label, amount) {
        const target =
          view === "days"
            ? new Date(year, month + amount, 1)
            : new Date(year + amount, 0, 1);
        const disabled =
          target.getFullYear() < 1 ||
          (amount > 0 &&
            (view === "years"
              ? decade + amount > limit.getFullYear()
              : target > limit));
        return makeButton(
          text,
          label,
          () => {
            cursor = target;
            rerender(label);
          },
          disabled,
        );
      }

      header.append(
        arrow(
          "«",
          "Previous year or decade",
          view === "days" ? -12 : view === "years" ? -10 : -1,
        ),
      );
      if (view === "days") {
        header.append(arrow("‹", "Previous month", -1));
      }
      if (view === "days") {
        heading.append(
          makeButton(String(year), "Choose year", () => {
            view = "years";
            rerender("Choose year range");
          }),
          makeButton(
            cursor.toLocaleDateString("en", { month: "short" }),
            "Choose month",
            () => {
              view = "months";
              rerender("Choose year");
            },
          ),
        );
      } else if (view === "years") {
        const range = document.createElement("span");
        range.textContent = `${decade}–${decade + 9}`;
        heading.append(range);
      } else {
        heading.append(
          makeButton(String(year), "Choose year", () => {
            view = "years";
            rerender("Choose year range");
          }),
        );
      }
      header.append(heading);
      if (view === "days") {
        header.append(arrow("›", "Next month", 1));
      }
      header.append(
        arrow(
          "»",
          "Next year or decade",
          view === "days" ? 12 : view === "years" ? 10 : 1,
        ),
      );

      const grid = document.createElement("div");
      grid.className = `profile-calendar__grid profile-calendar__grid--${view}`;

      if (view === "years") {
        for (let value = decade - 1; value <= decade + 10; value++) {
          const button = makeButton(
            String(value),
            `Select year ${value}`,
            () => {
              cursor = new Date(value, month, 1);
              view = "days";
              rerender("Choose year");
            },
            value < 1 || value > limit.getFullYear(),
          );
          button.classList.toggle(
            "is-outside",
            value < decade || value > decade + 9,
          );
          button.classList.toggle(
            "is-selected",
            selected?.getFullYear() === value,
          );
          grid.append(button);
        }
      } else if (view === "months") {
        for (let value = 0; value < 12; value++) {
          const date = new Date(year, value, 1);
          const text = date.toLocaleDateString("en", { month: "short" });
          const button = makeButton(
            text,
            `Select ${text} ${year}`,
            () => {
              cursor = date;
              view = "days";
              rerender("Choose month");
            },
            date > limit,
          );
          button.classList.toggle(
            "is-selected",
            selected?.getFullYear() === year && selected?.getMonth() === value,
          );
          grid.append(button);
        }
      } else {
        for (const day of ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]) {
          const weekday = document.createElement("span");
          weekday.className = "profile-calendar__weekday";
          weekday.textContent = day;
          grid.append(weekday);
        }
        const offset = new Date(year, month, 1).getDay();
        for (let index = 0; index < 42; index++) {
          const date = new Date(year, month, index - offset + 1);
          const value = dateValue(date);
          const button = makeButton(
            String(date.getDate()),
            date.toLocaleDateString("en", {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
            () => {
              birthDateInput.value = value;
              birthDateInput.dispatchEvent(
                new Event("input", { bubbles: true }),
              );
              birthDateInput.dispatchEvent(
                new Event("change", { bubbles: true }),
              );
              syncDisplay();
              closeCalendar();
              display.focus();
            },
            date > limit || date.getFullYear() < 1,
          );
          button.classList.toggle("is-outside", date.getMonth() !== month);
          button.classList.toggle(
            "is-selected",
            value === birthDateInput.value,
          );
          button.classList.toggle(
            "is-today",
            dateValue(date) === dateValue(limit),
          );
          button.setAttribute(
            "aria-pressed",
            String(value === birthDateInput.value),
          );
          grid.append(button);
        }
      }
      calendar.append(header, grid);
    }

    display.addEventListener("click", (event) => {
      event.preventDefault();
      if (birthDateInput.disabled) return;
      if (!calendar.hidden) {
        closeCalendar();
        return;
      }
      const selected = selectedDate() || today();
      cursor = new Date(selected.getFullYear(), selected.getMonth(), 1);
      view = "days";
      renderCalendar();
      calendar.hidden = false;
      display.setAttribute("aria-expanded", "true");
    });

    wrapper.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCalendar();
        display.focus();
      }
    });
    document.addEventListener("click", (event) => {
      if (!wrapper.contains(event.target)) closeCalendar();
    });
    wrapper.addEventListener("focusout", () => {
      requestAnimationFrame(() => {
        if (!wrapper.contains(document.activeElement)) closeCalendar();
      });
    });
    birthDateInput.addEventListener("input", syncDisplay);
    birthDateInput.addEventListener("change", syncDisplay);
    new MutationObserver(syncDisplay).observe(birthDateInput, {
      attributes: true,
      attributeFilter: ["disabled"],
    });
    document.addEventListener("profile:updated", syncDisplay);
    discardButton?.addEventListener("click", syncDisplay);
    syncDisplay();
  }
}

import { getCategories } from "../api/categories.js";
import { currentCart, editQuantity, removeFromCart } from "../api/cart.js";
import { checkout, getCurrentUser } from "../api/users.js";
import { getFavorites } from "../api/favorites.js";

export function setUserAvatar(element, initials, pictureUrl = "") {
  if (!element) return;

  const fallback = initials || "U";
  const url = String(pictureUrl || "").trim();

  element.dataset.avatarUrl = url;
  element.textContent = fallback;

  if (!url) return;

  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";

  image.onload = () => {
    if (element.isConnected && element.dataset.avatarUrl === url) {
      element.replaceChildren(image);
    }
  };

  image.onerror = () => {
    if (element.isConnected && element.dataset.avatarUrl === url) {
      element.textContent = fallback;
    }
  };

  image.src = url;
}

export function initHeader() {
  const header = document.querySelector(".site-header");

  if (!header) {
    console.error("Header not found");
    return;
  }

  if (header.dataset.initialized === "true") return;
  header.dataset.initialized = "true";

  // ძიება

  const headerSearchInputs = header.querySelectorAll('input[type="search"]');

  const initialSearch =
    new URLSearchParams(window.location.search).get("search") || "";

  headerSearchInputs.forEach((input) => {
    input.value = initialSearch;

    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;

      event.preventDefault();

      const search = input.value.trim();
      const url = new URL("/products/products.html", window.location.origin);

      if (search) {
        url.searchParams.set("search", search);
      }

      window.location.href = url.href;
    });
  });

  // Header-ის ფუნქციების ინიციალიზაცია, აქტიური ნავიგაციის განსაზღვრა და ინტერაქტიული ელემენტების მოძიება

  initHeaderFavorites(header);

  loadHeaderCategories(header);

  const homeLink = document.querySelector('.nav-link[href="/index.html"]');
  const shopLink = document.querySelector(
    '.nav-link[href="/products/products.html"]',
  );
  const categoriesLink = document.querySelector(".dropdown-trigger");

  const currentPath = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const category = params.get("category");

  homeLink?.classList.remove("active");
  shopLink?.classList.remove("active");
  categoriesLink?.classList.remove("active");

  if (currentPath.endsWith("/index.html") || currentPath === "/") {
    homeLink?.classList.add("active");
  } else if (currentPath.includes("/products/products.html") && category) {
    categoriesLink?.classList.add("active");
  } else if (currentPath.includes("/products/products.html")) {
    shopLink?.classList.add("active");
  }

  const burger = header.querySelector(".burger-menu");
  const mobileMenu = header.querySelector(".mobile-menu");
  const closeMenuButton = header.querySelector(".mobile-menu-close");

  const cartDrawer = header.querySelector("[data-cart-drawer]");
  const cartBackdrop = header.querySelector("[data-cart-backdrop]");
  const openCartButtons = header.querySelectorAll("[data-open-cart]");
  const closeCartButton = header.querySelector("[data-close-cart]");

  const logoutButtons = header.querySelectorAll("[data-logout]");
  const avatarElements = header.querySelectorAll("[data-user-avatar]");

  const accessToken = localStorage.getItem("accessToken");

  // ავტორიზაცია / სტუმარი - ჰედერის შეცვლა

  if (accessToken) {
    header.classList.add("is-authenticated");

    const fallbackInitials = getUserInitials(accessToken);
    let avatarVersion = 0;

    function updateHeaderAvatars(profile = {}) {
      avatarVersion++;

      const firstName = String(profile.firstName || "").trim();
      const lastName = String(profile.lastName || "").trim();

      const initials =
        firstName && lastName
          ? `${firstName[0]}${lastName[0]}`.toUpperCase()
          : fallbackInitials;

      avatarElements.forEach((avatar) => {
        setUserAvatar(avatar, initials, profile.pictureUrl);
      });
    }

    updateHeaderAvatars();

    const requestVersion = avatarVersion;

    getCurrentUser()
      .then((response) => {
        if (!header.isConnected || requestVersion !== avatarVersion) return;

        const user = response?.data ?? response;

        if (!user || typeof user !== "object") return;

        updateHeaderAvatars({
          firstName: user.firstName,
          lastName: user.lastName,
          pictureUrl: user.details?.pictureUrl,
        });
      })
      .catch((error) => {
        console.error("Could not load profile avatar:", error);
      });

    document.addEventListener("profile:updated", (event) => {
      if (!header.isConnected) return;
      updateHeaderAvatars(event.detail || {});
    });

    showLoginSuccessToastOnce();
  } else {
    header.classList.remove("is-authenticated");
  }

  // მობილური მენიუ

  const openMobileMenu = () => {
    if (!mobileMenu || !burger) return;

    closeCart();

    mobileMenu.classList.add("open");
    burger.setAttribute("aria-expanded", "true");
    mobileMenu.setAttribute("aria-hidden", "false");

    lockPage();
  };

  const closeMobileMenu = () => {
    if (!mobileMenu || !burger) return;

    mobileMenu.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    mobileMenu.setAttribute("aria-hidden", "true");

    unlockPageIfPossible();
  };

  burger?.addEventListener("click", openMobileMenu);
  closeMenuButton?.addEventListener("click", closeMobileMenu);

  // კალათა

  function openCart() {
    if (!cartDrawer || !cartBackdrop) return;

    closeMobileMenu();

    cartDrawer.classList.add("open");
    cartBackdrop.classList.add("open");

    cartDrawer.setAttribute("aria-hidden", "false");

    lockPage();
  }

  function closeCart() {
    if (!cartDrawer || !cartBackdrop) return;

    cartDrawer.classList.remove("open");
    cartBackdrop.classList.remove("open");

    cartDrawer.setAttribute("aria-hidden", "true");

    unlockPageIfPossible();
  }

  openCartButtons.forEach((button) => {
    button.addEventListener("click", openCart);
  });

  closeCartButton?.addEventListener("click", closeCart);
  cartBackdrop?.addEventListener("click", closeCart);

  // სისტემიდან გამოსვლა

  logoutButtons.forEach((button) => {
    button.addEventListener("click", () => {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");

      sessionStorage.removeItem("loginSuccessShown");

      window.location.href = "/index.html";
    });
  });

  // კალათის ჩატვირთვა და თეგების განახლება

  const cartCount = header.querySelector("[data-cart-count]");
  const cartEmpty = header.querySelector("[data-cart-empty]");
  const cartItems = header.querySelector("[data-cart-items]");
  const cartSummary = header.querySelector("[data-cart-summary]");
  const cartTotal = header.querySelector("[data-cart-total]");
  const cartSubtotal = header.querySelector("[data-cart-subtotal]");
  const cartStatus = header.querySelector("[data-cart-status]");
  const checkoutButton = header.querySelector("[data-cart-checkout]");
  const badges = header.querySelectorAll("[data-cart-badge]");
  let items = [];
  let requestVersion = 0;
  let loading = false;
  let busy = false;
  let loaded = false;

  const money = (value) =>
    `USD ${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

  function setStatus(message) {
    if (cartStatus) cartStatus.textContent = message;
  }

  const cartRows = new Map();

  function renderCart() {
    const count = items.reduce((sum, item) => sum + Number(item.quantity), 0);
    if (cartCount)
      cartCount.textContent = `(${count} ${count === 1 ? "item" : "items"})`;
    badges.forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
    if (cartEmpty) cartEmpty.hidden = !loaded || items.length > 0;
    if (cartSummary) cartSummary.hidden = !loaded || items.length === 0;
    if (cartTotal)
      cartTotal.textContent = money(
        items.reduce(
          (sum, item) =>
            sum +
            Number(
              item.totalPrice ?? Number(item.price) * Number(item.quantity),
            ),
          0,
        ),
      );
    if (cartSubtotal && cartTotal)
      cartSubtotal.textContent = cartTotal.textContent;
    if (checkoutButton)
      checkoutButton.disabled = busy || loading || !loaded || !items.length;
    if (!cartItems) return;
    cartItems.hidden = !loaded || !items.length;
    const activeIds = new Set(items.map((item) => item.id));
    cartRows.forEach((entry, id) => {
      if (!activeIds.has(id)) {
        entry.row.remove();
        cartRows.delete(id);
      }
    });
    let position = 0;
    items.forEach((item) => {
      const existing = cartRows.get(item.id);
      if (existing) {
        Object.assign(existing.item, item);
        Object.assign(existing.product, item.product || {});
        existing.quantity.textContent = String(item.quantity);
        existing.price.textContent = money(
          item.price ?? existing.product.price,
        );
        existing.total.textContent = money(
          item.totalPrice ??
            Number(item.price ?? existing.product.price) *
              Number(item.quantity),
        );
        existing.name.textContent = existing.product.name || "Product";
        const imageUrl = existing.product.imageUrl || "";
        if (existing.image.getAttribute("src") !== imageUrl)
          existing.image.src = imageUrl;
        existing.image.alt = existing.name.textContent;
        existing.minus.disabled = busy || loading;
        existing.plus.disabled =
          busy ||
          loading ||
          Number(item.quantity) >= Number(existing.product.stock);
        existing.remove.disabled = busy || loading;
        if (cartItems.children[position] !== existing.row) {
          cartItems.insertBefore(
            existing.row,
            cartItems.children[position] || null,
          );
        }
        position++;
        return;
      }
      const product = item.product || {};
      const row = document.createElement("article");
      row.className = "drawer-item";
      const image = document.createElement("img");
      image.className = "drawer-item__image";
      image.src = product.imageUrl || "";
      image.alt = product.name || "Product";
      image.loading = "lazy";
      const info = document.createElement("div");
      info.className = "drawer-item__info";
      const name = document.createElement("h3");
      name.textContent = product.name || "Product";
      const price = document.createElement("p");
      price.className = "drawer-item__price";
      price.textContent = money(item.price ?? product.price);
      const controls = document.createElement("div");
      controls.className = "drawer-item__controls";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute(
        "aria-label",
        `Decrease quantity of ${name.textContent}`,
      );
      minus.disabled = busy || loading;
      minus.addEventListener("click", () =>
        mutateCart(() =>
          Number(item.quantity) <= 1
            ? removeFromCart(Number(product.id), Number(item.id))
            : editQuantity(Number(item.id), Number(item.quantity) - 1),
        ),
      );
      const quantity = document.createElement("span");
      quantity.textContent = String(item.quantity);
      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute(
        "aria-label",
        `Increase quantity of ${name.textContent}`,
      );
      plus.disabled =
        busy || loading || Number(item.quantity) >= Number(product.stock);
      plus.addEventListener("click", () =>
        mutateCart(() =>
          editQuantity(Number(item.id), Number(item.quantity) + 1),
        ),
      );
      controls.append(minus, quantity, plus);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "drawer-item__remove";
      remove.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
      remove.setAttribute("aria-label", `Remove ${name.textContent}`);
      remove.disabled = busy || loading;
      remove.addEventListener("click", () =>
        mutateCart(() => removeFromCart(Number(product.id), Number(item.id))),
      );
      const total = document.createElement("strong");
      total.className = "drawer-item__total";
      total.textContent = money(
        item.totalPrice ??
          Number(item.price ?? product.price) * Number(item.quantity),
      );
      info.append(name, price, controls);
      row.append(image, info, total, remove);
      cartRows.set(item.id, {
        row,
        item,
        product,
        image,
        name,
        price,
        quantity,
        total,
        minus,
        plus,
        remove,
      });
      cartItems.insertBefore(row, cartItems.children[position] || null);
      position++;
    });
  }

  async function refreshHeaderCart() {
    if (!header.isConnected) return;
    const version = ++requestVersion;
    loading = true;
    if (!loaded) setStatus("Loading cart…");
    renderCart();
    try {
      if (!localStorage.getItem("accessToken")) {
        items = [];
        loaded = false;
        setStatus("Please sign in to view your cart.");
        return;
      }
      const collected = [];
      const seen = new Set();
      let page = 1;
      let data;
      do {
        const response = await currentCart(20, page);
        data = response?.data;
        if (!Array.isArray(data?.items))
          throw new Error("Invalid cart response.");
        let added = 0;
        for (const item of data.items) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          collected.push(item);
          added++;
        }
        if (data.hasMore && !added)
          throw new Error("Could not load remaining cart items.");
        page++;
      } while (data.hasMore);
      if (version !== requestVersion || !header.isConnected) return;
      items = collected;
      loaded = true;
      setStatus("");
    } catch (error) {
      if (version === requestVersion)
        setStatus(`${error.message} Reopen Cart to retry.`);
    } finally {
      if (version === requestVersion && header.isConnected) {
        loading = false;
        renderCart();
      }
    }
  }

  async function mutateCart(action, successMessage = "") {
    if (busy || loading || !loaded) return;
    busy = true;
    setStatus("");
    renderCart();
    let message = successMessage;
    try {
      await action();
      document.dispatchEvent(new CustomEvent("cart:updated"));
    } catch (error) {
      message = error.message || "Could not update cart.";
    } finally {
      await refreshHeaderCart();
      busy = false;
      renderCart();
      if (message && loaded) setStatus(message);
    }
  }

  checkoutButton?.addEventListener("click", () => {
    if (!items.length) return;
    mutateCart(checkout, "Order placed successfully.");
  });
  document.addEventListener("cart:updated", () => {
    if (!busy) refreshHeaderCart();
  });
  openCartButtons.forEach((button) =>
    button.addEventListener("click", () => {
      if (!busy) refreshHeaderCart();
    }),
  );
  refreshHeaderCart();

  // Escape ღილაკით კალათისა და მობილური მენიუს დახურვა

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    if (cartDrawer?.classList.contains("open")) {
      closeCart();
      return;
    }

    if (mobileMenu?.classList.contains("open")) {
      closeMobileMenu();
    }
  });

  // სქროლვა

  // გვერდის სქროლის დაბლოკვა

  function lockPage() {
    document.body.style.overflow = "hidden";
  }

  // გვერდის სქროლის აღდგენა კალათისა და მობილური მენიუს დახურვის შემდეგ

  function unlockPageIfPossible() {
    const menuOpen = mobileMenu?.classList.contains("open");
    const cartOpen = cartDrawer?.classList.contains("open");

    if (!menuOpen && !cartOpen) {
      document.body.style.overflow = "";
    }
  }
}

// ტოკენიდან მომხმარებლის ინიციალების მიღება ავატარისთვის

function getUserInitials(token) {
  try {
    const payloadPart = token.split(".")[1];

    if (!payloadPart) {
      return "U";
    }

    const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");

    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);

    const payload = JSON.parse(
      decodeURIComponent(
        Array.from(atob(padded))
          .map(
            (character) =>
              "%" + character.charCodeAt(0).toString(16).padStart(2, "0"),
          )
          .join(""),
      ),
    );

    const nameClaimEntry = Object.entries(payload).find(
      ([key]) => key === "name" || key.endsWith("/name"),
    );

    const fullName =
      nameClaimEntry?.[1] || payload.unique_name || payload.email || "";

    const parts = String(fullName).trim().split(/\s+/).filter(Boolean);

    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }

    return "U";
  } catch (error) {
    console.error("Could not read user initials from token:", error);
    return "U";
  }
}

// წარმატებული ავტორიზაციის შეტყობინების ერთჯერადი ჩვენება

function showLoginSuccessToastOnce() {
  if (sessionStorage.getItem("loginSuccessShown") === "true") {
    return;
  }

  sessionStorage.setItem("loginSuccessShown", "true");

  const toast = document.createElement("div");

  toast.className = "login-success-toast";

  toast.innerHTML = `
    <div class="login-success-toast__icon" aria-hidden="true">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    </div>

    <span>Login successful!</span>

    <button
      class="login-success-toast__close"
      type="button"
      aria-label="Close notification"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    </button>
  `;

  document.body.append(toast);

  requestAnimationFrame(() => {
    toast.classList.add("show");
  });

  const removeToast = () => {
    toast.classList.remove("show");

    window.setTimeout(() => {
      toast.remove();
    }, 250);
  };

  toast
    .querySelector(".login-success-toast__close")
    ?.addEventListener("click", removeToast);

  window.setTimeout(removeToast, 4500);
}

// კატეგორიების მიღება API-დან და დესკტოპისა და მობილურის მენიუში ჩვენება

async function loadHeaderCategories(header) {
  const desktopMenu = header.querySelector("[data-header-categories]");
  const mobileMenu = header.querySelector("[data-mobile-categories]");
  const menus = [desktopMenu, mobileMenu].filter(Boolean);

  if (!menus.length) return;

  try {
    const categories = await getCategories();

    if (!Array.isArray(categories)) {
      throw new Error("Invalid categories response.");
    }

    menus.forEach((menu) => {
      const fragment = document.createDocumentFragment();

      categories.forEach((category) => {
        const link = document.createElement("a");
        const params = new URLSearchParams({
          category: String(category.id),
        });

        link.href = `/products/products.html?${params}`;

        const name = document.createElement("span");
        name.textContent = category.name;
        link.append(name);

        if (menu === desktopMenu) {
          const count = document.createElement("span");
          count.className = "category-count";
          count.textContent = String(category.productCount ?? 0);
          link.append(count);
        }

        fragment.append(link);
      });

      if (!categories.length) {
        const message = document.createElement("p");
        message.textContent = "No categories available.";
        fragment.append(message);
      }

      menu.replaceChildren(fragment);
    });
  } catch (error) {
    console.error("Could not load header categories:", error);

    menus.forEach((menu) => {
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      message.textContent = "Could not load categories.";

      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry";

      retry.addEventListener("click", () => {
        menus.forEach((container) => {
          container.setAttribute("aria-busy", "true");
          container.textContent = "Loading categories...";
        });

        loadHeaderCategories(header);
      });

      menu.replaceChildren(message, retry);
    });
  } finally {
    menus.forEach((menu) => menu.setAttribute("aria-busy", "false"));
  }
}

// ჰედერში ფავორიტების რაოდენობის ჩვენება და მისი ავტომატური განახლება

function initHeaderFavorites(header) {
  const links = header.querySelectorAll(".header-heart, .mobile-heart");

  let requestVersion = 0;

  async function refreshCount() {
    const version = ++requestVersion;

    try {
      let count = 0;

      if (localStorage.getItem("accessToken")) {
        const data = await getFavorites(1, 1);

        count = Number(data.totalCount);

        if (!Number.isSafeInteger(count) || count < 0) {
          throw new Error("Invalid favorites count.");
        }
      }

      if (version !== requestVersion || !header.isConnected) return;

      links.forEach((link) => {
        const badge = link.querySelector("[data-favorites-badge]");

        badge.textContent = String(count);
        badge.hidden = count === 0;

        link.setAttribute(
          "aria-label",
          `Favorites: ${count} ${count === 1 ? "item" : "items"}`,
        );
      });
    } catch (error) {
      console.error("Could not update favorites count:", error);
    }
  }

  document.addEventListener("favorites:updated", refreshCount);

  document.addEventListener("favorites:notify", (event) => {
    if (!header.isConnected) return;

    showNotification(event.detail?.message);
  });

  refreshCount();
}

let favoritesNotificationTimer;

// წარმატებისა და შეცდომის დროებითი შეტყობინებების ჩვენება

export function showNotification(message, type = "success") {
  if (!message) return;

  window.clearTimeout(favoritesNotificationTimer);
  document.querySelector(".favorites-notification")?.remove();

  const notification = document.createElement("div");
  notification.className = "favorites-notification";
  const isError = type === "error";
  if (isError) {
    notification.classList.add("favorites-notification--error");
    notification.style.color = "#ff4d4f";
    notification.style.borderColor = "#ff4d4f";
  }

  notification.innerHTML = `
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10"></circle>
      ${isError ? '<path d="M8 8L16 16M16 8L8 16"></path>' : '<polyline points="8 12 11 15 16 9"></polyline>'}
    </svg>

    <span role="status" aria-live="polite"></span>

    <button type="button" aria-label="Close notification">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6L18 18M18 6L6 18"></path>
      </svg>
    </button>
  `;

  document.body.append(notification);

  requestAnimationFrame(() => {
    if (notification.isConnected) {
      const content = notification.querySelector("[role='status']");
      if (isError) {
        content.setAttribute("role", "alert");
        const title = document.createElement("strong");
        title.textContent = "Error";
        title.style.display = "block";
        const description = document.createElement("span");
        description.textContent = message;
        description.style.cssText =
          "display:block;color:#535353;margin-top:4px;font-weight:400;";
        content.append(title, description);
      } else {
        content.textContent = message;
      }
    }
  });

  const close = () => {
    window.clearTimeout(favoritesNotificationTimer);
    notification.remove();
  };

  notification.querySelector("button").addEventListener("click", close);

  favoritesNotificationTimer = window.setTimeout(close, 5000);
}

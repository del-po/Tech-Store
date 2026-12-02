import { initHeader } from "./header/header.js";
import { getCategories } from "./api/categories.js";

const headerMount = document.querySelector("[data-header]");
const heroMount = document.querySelector("[data-hero]");
const footerMount = document.querySelector("[data-footer]");
const shopByCategoryMount = document.querySelector("[data-shop-by-category]");
const featuredProductsMount = document.querySelector(
  "[data-featured-products]",
);
const newArrivalsMount = document.querySelector("[data-new-arrivals]");
const commerceMount = document.querySelector("[data-commerce]");

// --------------------------------
// წარმატებული ავტორიზაციის შეტყობინება
// --------------------------------

function showLoginSuccess() {
  const message = sessionStorage.getItem("stepTechLoginSuccess");

  if (!message) return;

  sessionStorage.removeItem("stepTechLoginSuccess");

  const notification = document.createElement("div");
  notification.className = "success-notification";

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");

  icon.setAttribute("class", "success-notification__icon");
  icon.setAttribute("width", "24");
  icon.setAttribute("height", "24");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "2");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");

  icon.innerHTML = `
    <circle cx="12" cy="12" r="10"></circle>
    <polyline points="8 12 11 15 16 9"></polyline>
  `;

  const text = document.createElement("p");
  text.className = "success-notification__message";
  text.setAttribute("role", "status");
  text.setAttribute("aria-live", "polite");
  text.setAttribute("aria-atomic", "true");

  const closeButton = document.createElement("button");
  closeButton.className = "success-notification__close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close notification");

  closeButton.innerHTML = `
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
  `;

  notification.append(icon, text, closeButton);
  document.body.append(notification);

  requestAnimationFrame(() => {
    if (notification.isConnected) {
      text.textContent = message;
    }
  });

  const timer = window.setTimeout(closeNotification, 5000);

  function closeNotification() {
    window.clearTimeout(timer);
    notification.remove();
  }

  closeButton.addEventListener("click", closeNotification);
}

showLoginSuccess();

// --------------------------------
// სექციების ჩამტვირთველი
// --------------------------------

async function loadSection(mount, path) {
  if (!mount) return false;

  const response = await fetch(path);

  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }

  mount.innerHTML = await response.text();

  return true;
}

// --------------------------------
// ჰედერი
// --------------------------------

async function loadHeader() {
  try {
    if (await loadSection(headerMount, "./header/header.xml")) {
      await initHeader();
    }
  } catch (error) {
    console.error("Could not load header:", error);
  }
}

// --------------------------------
// ჰერო სექცია
// --------------------------------

async function loadHero() {
  try {
    await loadSection(heroMount, "./home/hero/hero.xml");
  } catch (error) {
    console.error("Could not load hero:", error);
  }
}

// --------------------------------
// შოპინგი კატეგორიების მიხედვით
// --------------------------------

async function loadShopByCategory() {
  try {
    if (
      await loadSection(
        shopByCategoryMount,
        "./home/shop-by-category/shop-by-category.xml",
      )
    ) {
      await loadCategoryCards();
    }
  } catch (error) {
    console.error("Could not load Shop by Category:", error);
  }
}

async function loadCategoryCards() {
  const grid = shopByCategoryMount?.querySelector("[data-category-grid]");

  if (!grid) return;

  grid.setAttribute("aria-busy", "true");
  grid.textContent = "Loading categories...";

  try {
    const categories = await getCategories();

    if (!Array.isArray(categories)) {
      throw new Error("Invalid categories response.");
    }

    const fragment = document.createDocumentFragment();

    categories.slice(0, 4).forEach((category) => {
      const card = document.createElement("a");
      card.className = "category-card";

      const params = new URLSearchParams({
        category: String(category.id),
      });

      card.href = `/products/products.html?${params}`;

      const image = document.createElement("img");
      image.className = "category-image";
      image.src = category.imageUrl;
      image.alt = category.name;
      image.loading = "lazy";

      const info = document.createElement("div");
      info.className = "category-info";

      const title = document.createElement("h3");
      title.textContent = category.name;

      const count = document.createElement("p");
      const productCount = category.productCount ?? 0;

      count.textContent = `${productCount} ${productCount === 1 ? "product" : "products"}`;

      info.append(title, count);

      const arrow = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg",
      );

      arrow.setAttribute("class", "category-arrow");
      arrow.setAttribute("width", "20");
      arrow.setAttribute("height", "20");
      arrow.setAttribute("viewBox", "0 0 24 24");
      arrow.setAttribute("fill", "none");
      arrow.setAttribute("stroke", "currentColor");
      arrow.setAttribute("stroke-width", "2");
      arrow.setAttribute("stroke-linecap", "round");
      arrow.setAttribute("stroke-linejoin", "round");
      arrow.setAttribute("aria-hidden", "true");

      arrow.innerHTML = `
        <line x1="5" y1="12" x2="19" y2="12"></line>
        <polyline points="12 5 19 12 12 19"></polyline>
      `;

      card.append(image, info, arrow);
      fragment.append(card);
    });

    if (!categories.length) {
      const message = document.createElement("p");
      message.textContent = "No categories available.";
      fragment.append(message);
    }

    grid.replaceChildren(fragment);
  } catch (error) {
    console.error("Could not load category cards:", error);

    const message = document.createElement("p");
    message.setAttribute("role", "status");
    message.textContent = "Could not load categories.";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry";
    retry.addEventListener("click", loadCategoryCards);

    grid.replaceChildren(message, retry);
  } finally {
    grid.setAttribute("aria-busy", "false");
  }
}

// --------------------------------
// გამორჩეული პროდუქტები
// --------------------------------

async function loadFeaturedProducts() {
  try {
    if (
      await loadSection(
        featuredProductsMount,
        "./home/featured-products/featured-products.xml",
      )
    ) {
      const { initFeaturedProducts } =
        await import("./home/featured-products/featured-products.js");

      await initFeaturedProducts();
    }
  } catch (error) {
    console.error("Could not load Featured Products:", error);
  }
}

// --------------------------------
// ახალი პროდუქტები
// --------------------------------

async function loadNewArrivals() {
  try {
    if (
      await loadSection(
        newArrivalsMount,
        "./home/new-arrivals/new-arrivals.xml",
      )
    ) {
      const { initNewArrivals } =
        await import("./home/new-arrivals/new-arrivals.js");

      await initNewArrivals();
    }
  } catch (error) {
    console.error("Could not load New Arrivals:", error);
  }
}

// --------------------------------
// კომერცია
// --------------------------------

async function loadCommerce() {
  try {
    await loadSection(commerceMount, "./home/commerce/commerce.xml");
  } catch (error) {
    console.error("Could not load Commerce:", error);
  }
}

// --------------------------------
// ფუტერი
// --------------------------------

async function loadFooter() {
  try {
    await loadSection(footerMount, "./footer/footer.html");
  } catch (error) {
    console.error("Could not load footer:", error);
  }
}

// --------------------------------
// ჩატვირთვა
// --------------------------------

loadHeader();
loadHero();
loadShopByCategory();
loadFeaturedProducts();
loadFooter();
loadNewArrivals();
loadCommerce();

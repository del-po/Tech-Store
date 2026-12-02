import { initHeader } from "../../header/header.js";
import { getProductById, getProducts } from "../../api/products.js";
import { addToCart } from "../../api/cart.js";
import { addToFavorites, removeFromFavorites } from "../../api/favorites.js";
import {
  getProductReviews,
  createReview,
  updateReview,
} from "../../api/reviews.js";
import { createProductCard } from "../product-card/product-card.js";

// ელემენტები

const page = document.querySelector("[data-individual-product]");
const headerMount = document.querySelector("[data-header]");
const footerMount = document.querySelector("[data-footer]");

const toast = document.querySelector("[data-product-toast]");
const toastMessage = document.querySelector("[data-product-toast-message]");

const reviewModal = document.querySelector("[data-review-modal]");
const reviewModalTitle = document.querySelector("[data-review-modal-title]");
const reviewPicker = document.querySelector("[data-review-picker]");
const reviewForm = document.querySelector("[data-review-form]");
const reviewFormMessage = document.querySelector("[data-review-form-message]");
const reviewSubmitButton = document.querySelector("[data-review-submit]");

// ვარსკვლავის svg

const STAR_PATH =
  "M908.1 353.1l-253.9-36.9L540.7 86.1c-3.1-6.3-8.2-11.4-14.5-14.5-15.8-7.8-35-1.3-42.9 14.5L369.8 316.2l-253.9 36.9c-7 1-13.4 4.3-18.3 9.3a32.05 32.05 0 00.6 45.3l183.7 179.1-43.4 252.9a31.95 31.95 0 0046.4 33.7L512 754l227.1 119.4c6.2 3.3 13.4 4.4 20.3 3.2 17.4-3 29.1-19.5 26.1-36.9l-43.4-252.9 183.7-179.1c5-4.9 8.3-11.3 9.3-18.3 2.7-17.5-9.5-33.7-27-36.3z";

// პროდუქტის გვერდის მიმდინარე მდგომარეობის შენახვა

const state = {
  productId: null,

  product: null,

  images: [],
  selectedImage: "",

  specifications: [],

  reviews: [],
  totalReviews: 0,
  reviewsError: "",
  ownReview: null,

  relatedProducts: [],
  relatedLoading: true,
  relatedError: "",

  activeTab: "description",

  quantity: 1,

  selectedReviewRate: 0,
  submittingReview: false,
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeRating(value) {
  const rating = Number(value);

  return Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0;
}

function validId(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function unwrapData(response) {
  return response?.data ?? response;
}

function normalizeCategory(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function getProductName(product = state.product) {
  return String(product?.name ?? product?.title ?? "Product");
}

function getCategoryName(product = state.product) {
  return String(
    product?.category?.name ?? product?.categoryName ?? product?.category ?? "",
  );
}

function getCategoryId(product = state.product) {
  return product?.category?.id ?? product?.categoryId ?? null;
}

function getBrand(product = state.product) {
  return String(product?.brand ?? product?.manufacturer ?? "");
}

function getStock(product = state.product) {
  const stock = Number(product?.stock ?? product?.quantity ?? 0);

  return Number.isFinite(stock) ? Math.max(0, stock) : 0;
}

function getDescription(product = state.product) {
  return String(
    product?.description ??
      product?.shortDescription ??
      product?.details ??
      product?.summary ??
      "No description is available for this product.",
  );
}

function getReviewRate(review) {
  return normalizeRating(review?.rating ?? review?.rate ?? 0);
}

function parseMaybeJson(value) {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) {
    return value;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

// პროდუქციის ფოტოები

function extractImages(product) {
  const images = [];

  const addImage = (value) => {
    if (!value) return;

    if (typeof value === "string") {
      const trimmed = value.trim();

      if (trimmed && !images.includes(trimmed)) {
        images.push(trimmed);
      }

      return;
    }

    if (Array.isArray(value)) {
      value.forEach(addImage);
      return;
    }

    if (typeof value === "object") {
      addImage(
        value.imageUrl ??
          value.url ??
          value.src ??
          value.path ??
          value.image ??
          value.thumbnailUrl,
      );
    }
  };

  addImage(product?.imageUrl);
  addImage(product?.image);
  addImage(product?.thumbnailUrl);

  addImage(parseMaybeJson(product?.images));

  addImage(parseMaybeJson(product?.imageUrls));

  addImage(parseMaybeJson(product?.additionalImages));

  addImage(parseMaybeJson(product?.gallery));

  return images;
}

// სპეციფიკაციები

function extractSpecifications(product) {
  let source =
    product?.specifications ?? product?.specs ?? product?.features ?? null;

  source = parseMaybeJson(source);

  if (Array.isArray(source)) {
    return source
      .map((item) => {
        if (item == null) {
          return null;
        }

        if (typeof item === "string") {
          const [label, ...rest] = item.split(":");

          return {
            label: label?.trim() || "Specification",

            value: rest.join(":").trim() || item,
          };
        }

        if (typeof item === "object") {
          const label =
            item.label ??
            item.name ??
            item.key ??
            item.title ??
            "Specification";

          const value =
            item.value ?? item.description ?? item.content ?? item.text ?? "";

          return {
            label: String(label),
            value: String(value),
          };
        }

        return null;
      })
      .filter((item) => item && item.value);
  }

  if (source && typeof source === "object") {
    return Object.entries(source)
      .filter(
        ([, value]) => value !== null && value !== undefined && value !== "",
      )
      .map(([label, value]) => ({
        label,

        value: Array.isArray(value) ? value.join(", ") : String(value),
      }));
  }

  if (product?.model) {
    return [
      {
        label: "Model",
        value: String(product.model),
      },
    ];
  }

  return [];
}

// ვარსკვლავის ფუნქციები

function starSvg(size = 20) {
  return `
    <svg
      viewBox="64 64 896 896"
      focusable="false"
      width="${size}"
      height="${size}"
      aria-hidden="true"
    >
      <path d="${STAR_PATH}"></path>
    </svg>
  `;
}

function createRatingStars(value, size = 20) {
  const rating = normalizeRating(value);

  return Array.from({ length: 5 }, (_, index) => {
    const fill = Math.max(0, Math.min(1, rating - index)) * 100;

    return `
        <span
          class="rating-star"
          style="
            --star-size: ${size}px;
            --star-fill: ${fill}%;
          "
          aria-hidden="true"
        >
          <span class="rating-star__empty">
            ${starSvg(size)}
          </span>

          <span class="rating-star__filled">
            ${starSvg(size)}
          </span>
        </span>
      `;
  }).join("");
}

// მომხმარებელი

function getCurrentUser() {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    return null;
  }

  try {
    const encoded = token.split(".")[1];

    const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");

    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");

    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));

    const payload = JSON.parse(new TextDecoder().decode(bytes));

    return {
      id:
        payload.userId ??
        payload.id ??
        payload.nameid ??
        payload[
          "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
        ] ??
        payload.sub,

      email:
        payload.email ??
        payload[
          "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"
        ],
    };
  } catch {
    return null;
  }
}

// შეფასება

function isOwnReview(review) {
  const user = getCurrentUser();

  if (!user || !review?.user) {
    return false;
  }

  const sameId =
    user.id != null &&
    review.user.id != null &&
    String(user.id) === String(review.user.id);

  const sameEmail =
    Boolean(user.email && review.user.email) &&
    String(user.email).toLowerCase() ===
      String(review.user.email).toLowerCase();

  return sameId || sameEmail;
}

function formatDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getReviewName(review) {
  return (
    [review?.user?.firstName, review?.user?.lastName]
      .filter(Boolean)
      .join(" ") ||
    review?.user?.fullName ||
    review?.user?.name ||
    "Customer"
  );
}

function getReviewAvatar(review) {
  return String(
    review?.user?.imageUrl ??
      review?.user?.profilePicture ??
      review?.user?.profilePictureUrl ??
      review?.user?.pictureUrl ??
      review?.user?.avatarUrl ??
      "",
  );
}

function getInitial(name) {
  return (
    String(name || "C")
      .trim()
      .charAt(0)
      .toUpperCase() || "C"
  );
}

// ჰედერი

async function loadHeader() {
  if (!headerMount) {
    return;
  }

  try {
    const response = await fetch("../../header/header.xml");

    if (!response.ok) {
      throw new Error(`Header failed: ${response.status}`);
    }

    headerMount.innerHTML = await response.text();

    initHeader();
  } catch (error) {
    console.error("Could not load header:", error);
  }
}

// ფუტერი

async function loadFooter() {
  if (!footerMount) {
    return;
  }

  try {
    const response = await fetch("../../footer/footer.html");

    if (!response.ok) {
      throw new Error(`Footer failed: ${response.status}`);
    }

    footerMount.innerHTML = await response.text();
  } catch (error) {
    console.error("Could not load footer:", error);
  }
}

// წარმატების შეტყობინება

let toastTimer;

function showToast(message, type = "success") {
  if (!toast || !toastMessage) {
    return;
  }

  clearTimeout(toastTimer);

  toast.dataset.type = type;

  toastMessage.textContent = message;

  toast.hidden = false;

  requestAnimationFrame(() => {
    toast.classList.add("is-visible");
  });

  toastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");

    setTimeout(() => {
      toast.hidden = true;
    }, 200);
  }, 3000);
}

// ერორის შეტყობინება

function renderError(message) {
  if (!page) {
    return;
  }

  page.innerHTML = `
    <div class="individual-product__container">
      <div
        class="individual-product__error"
        role="alert"
      >
        <h1>Product unavailable</h1>

        <p>
          ${escapeHtml(message)}
        </p>

        <a href="../products.html">
          Back to Shop
        </a>
      </div>
    </div>
  `;
}

// ძირითადი გვერდი

function renderProductPage() {
  if (!page || !state.product) {
    return;
  }

  const product = state.product;

  const name = getProductName(product);

  const category = getCategoryName(product);

  const categoryId = getCategoryId(product);

  const brand = getBrand(product);

  const rating = normalizeRating(product.rating);

  const price = Number(product.price || 0);

  const stock = getStock(product);

  const inStock = stock > 0;

  const isFavorite = Boolean(product.isFavorite);

  const categoryValue = categoryId ?? category;

  const categoryHref = categoryValue
    ? `../products.html?category=${encodeURIComponent(String(categoryValue))}`
    : "../products.html";

  if (!state.images.length) {
    state.images = extractImages(product);
  }

  if (!state.selectedImage || !state.images.includes(state.selectedImage)) {
    state.selectedImage = state.images[0] || "";
  }

  state.specifications = extractSpecifications(product);

  document.title = `${name} — STEP TECH`;

  page.innerHTML = `
    <div class="individual-product__container">

      <!-- BREADCRUMB -->
      <nav
        class="product-breadcrumb"
        aria-label="Breadcrumb"
      >
        <a href="../products.html">
          Shop
        </a>

        <span aria-hidden="true">
          /
        </span>

        <a href="${categoryHref}">
          ${escapeHtml(category || "Products")}
        </a>

        <span aria-hidden="true">
          /
        </span>

        <strong>
          ${escapeHtml(name)}
        </strong>
      </nav>

      <!-- MAIN PRODUCT -->
      <div class="product-main">

        <!-- IMAGES -->
        <section
          class="product-gallery"
          aria-label="Product images"
        >
          <div class="product-gallery__main">
            ${
              state.selectedImage
                ? `
                  <img
                    src="${escapeHtml(state.selectedImage)}"
                    alt="${escapeHtml(name)}"
                    data-main-product-image
                  />
                `
                : `
                  <div class="product-gallery__placeholder">
                    No image available
                  </div>
                `
            }
          </div>

          <div
            class="product-gallery__thumbnails"
            role="list"
          >
            ${state.images
              .map(
                (image, index) => `
                  <button
                    class="
                      product-gallery__thumbnail
                      ${image === state.selectedImage ? "is-active" : ""}
                    "
                    type="button"
                    data-thumbnail="${index}"
                    aria-label="Show image ${index + 1}"
                    aria-pressed="${image === state.selectedImage}"
                    role="listitem"
                  >
                    <img
                      src="${escapeHtml(image)}"
                      alt="${escapeHtml(name)} thumbnail ${index + 1}"
                    />
                  </button>
                `,
              )
              .join("")}
          </div>
        </section>

        <!-- DETAILS -->
        <section class="product-details">

          <div class="product-details__meta">
            <span class="product-details__category">
              ${escapeHtml(category)}
            </span>

            <span
              class="product-details__dot"
              aria-hidden="true"
            ></span>

            <span class="product-details__brand">
              ${escapeHtml(brand)}
            </span>
          </div>

          <h1 class="product-details__title">
            ${escapeHtml(name)}
          </h1>

          <!-- RATING -->
          <div class="product-details__rating-row">

            <div
              class="product-details__stars"
              aria-label="${rating.toFixed(1)} out of 5 stars"
            >
              ${createRatingStars(rating, 20)}
            </div>

            <strong>
              ${rating.toFixed(1)}
            </strong>

            <button
              type="button"
              data-tab-jump="reviews"
            >
              (
              ${state.totalReviews}
              ${state.totalReviews === 1 ? "review" : "reviews"}
              )
            </button>
          </div>

          <!-- PRICE -->
          <p class="product-details__price">
            USD ${price.toLocaleString("en-US")}
          </p>

          <!-- STOCK -->
          <div
            class="
              product-details__stock
              ${inStock ? "is-in-stock" : "is-out-of-stock"}
            "
          >
            ${inStock ? `✓ In Stock (${stock} available)` : "Out of Stock"}
          </div>

          <!-- DESCRIPTION -->
          <p class="product-details__description">
            ${escapeHtml(getDescription(product))}
          </p>

          <div class="product-details__divider"></div>

          <!-- QUANTITY -->
          <div class="product-details__quantity-block">

            <span class="product-details__quantity-label">
              Quantity:
            </span>

            <div
              class="quantity-control"
              aria-label="Quantity selector"
            >
              <button
                type="button"
                data-quantity-minus
                aria-label="Decrease quantity"
                ${state.quantity <= 1 ? "disabled" : ""}
              >
                −
              </button>

              <span data-quantity-value>
                ${state.quantity}
              </span>

              <button
                type="button"
                data-quantity-plus
                aria-label="Increase quantity"
                ${!inStock || state.quantity >= stock ? "disabled" : ""}
              >
                +
              </button>
            </div>
          </div>

          <!-- PURCHASE BUTTONS -->
          <div class="product-details__purchase-row">

            <button
              class="product-details__cart-button"
              type="button"
              data-main-add-to-cart
              ${!inStock ? "disabled" : ""}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle
                  cx="9"
                  cy="21"
                  r="1"
                ></circle>

                <circle
                  cx="20"
                  cy="21"
                  r="1"
                ></circle>

                <path
                  d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"
                ></path>
              </svg>

              <span>
                ${inStock ? "Add to Cart" : "Out of Stock"}
              </span>
            </button>

            <button
              class="
                product-details__favorite-button
                ${isFavorite ? "is-favorite" : ""}
              "
              type="button"
              data-main-favorite
              aria-label="${
                isFavorite ? "Remove from favorites" : "Add to favorites"
              }"
              aria-pressed="${isFavorite}"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="${isFavorite ? "currentColor" : "none"}"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"
                ></path>
              </svg>
            </button>
          </div>
        </section>
      </div>

      <!-- TABS -->
      <section class="product-tabs">

        <div class="product-tabs__nav-wrap">

          <div
            class="product-tabs__nav"
            role="tablist"
            aria-label="Product information"
          >
            <button
              type="button"
              role="tab"
              data-tab="description"
              aria-selected="${state.activeTab === "description"}"
              class="${state.activeTab === "description" ? "is-active" : ""}"
            >
              Description
            </button>

            <button
              type="button"
              role="tab"
              data-tab="specifications"
              aria-selected="${state.activeTab === "specifications"}"
              class="${state.activeTab === "specifications" ? "is-active" : ""}"
            >
              Specifications
            </button>

            <button
              type="button"
              role="tab"
              data-tab="reviews"
              aria-selected="${state.activeTab === "reviews"}"
              class="${state.activeTab === "reviews" ? "is-active" : ""}"
            >
              Reviews (${state.totalReviews})
            </button>
          </div>

          <span
            class="product-tabs__more"
            aria-hidden="true"
          >
            •••
          </span>
        </div>

        <div
          class="product-tabs__content"
          data-tab-content
        ></div>
      </section>

      <!-- RELATED PRODUCTS -->
      <section
        class="related-products"
        aria-labelledby="related-products-title"
      >
        <h2 id="related-products-title">
          Related Products
        </h2>

        <div
          class="related-products__grid"
          data-related-products
        ></div>
      </section>
    </div>
  `;

  renderActiveTab();
  renderRelatedProducts();
}

// ტაბი

function renderActiveTab() {
  const content = page?.querySelector("[data-tab-content]");

  if (!content || !state.product) {
    return;
  }

  page.querySelectorAll("[data-tab]").forEach((button) => {
    const active = button.dataset.tab === state.activeTab;

    button.classList.toggle("is-active", active);

    button.setAttribute("aria-selected", String(active));
  });

  // აღწერა

  if (state.activeTab === "description") {
    content.innerHTML = `
      <div
        class="description-panel"
        role="tabpanel"
      >
        <h3>
          Product Description
        </h3>

        <p>
          ${escapeHtml(getDescription())}
        </p>
      </div>
    `;

    return;
  }

  // სპეციფიკაციები

  if (state.activeTab === "specifications") {
    content.innerHTML = state.specifications.length
      ? `
          <div
            class="specifications-panel"
            role="tabpanel"
          >
            ${state.specifications
              .map(
                ({ label, value }) => `
                  <div class="specifications-panel__row">

                    <strong>
                      ${escapeHtml(label)}
                    </strong>

                    <span>
                      ${escapeHtml(value)}
                    </span>
                  </div>
                `,
              )
              .join("")}
          </div>
        `
      : `
          <div
            class="specifications-panel"
            role="tabpanel"
          >
            <p>
              No specifications are available for this product.
            </p>
          </div>
        `;

    return;
  }

  // შეფასებები

  content.innerHTML = createReviewsPanel();
}

// შეფასებების პანელი

function createReviewsPanel() {
  if (state.reviewsError) {
    return `
      <div
        class="reviews-panel"
        role="tabpanel"
      >
        <div class="reviews-panel__actions">
          ${createWriteReviewButton()}
        </div>

        <p
          class="reviews-panel__error"
          role="status"
        >
          ${escapeHtml(state.reviewsError)}
        </p>
      </div>
    `;
  }

  const rating = normalizeRating(state.product?.rating);

  const distribution = [5, 4, 3, 2, 1].map((rate) => ({
    rate,

    count: state.reviews.filter(
      (review) => Math.round(getReviewRate(review)) === rate,
    ).length,
  }));

  const denominator = Math.max(1, state.reviews.length);

  return `
    <div
      class="reviews-panel"
      role="tabpanel"
    >
      <div class="reviews-panel__actions">
        ${createWriteReviewButton()}
      </div>

      <!-- REVIEW SUMMARY -->
      <div class="reviews-summary">

        <div class="reviews-summary__score">

          <strong>
            ${rating.toFixed(1)}
          </strong>

          <div
            class="reviews-summary__stars"
            aria-label="${rating.toFixed(1)} out of 5 stars"
          >
            ${createRatingStars(rating, 24)}
          </div>

          <span>
            Based on
            ${state.totalReviews}
            ${state.totalReviews === 1 ? "review" : "reviews"}
          </span>
        </div>

        <!-- DISTRIBUTION -->
        <div class="reviews-summary__distribution">

          ${distribution
            .map(
              ({ rate, count }) => `
                <div class="rating-distribution">

                  <span class="rating-distribution__label">
                    ${rate} ★
                  </span>

                  <span class="rating-distribution__track">

                    <span
                      class="rating-distribution__fill"
                      style="
                        width: ${(count / denominator) * 100}%
                      "
                    ></span>
                  </span>

                  <span class="rating-distribution__count">
                    ${count}
                  </span>
                </div>
              `,
            )
            .join("")}
        </div>
      </div>

      <!-- REVIEW CARDS -->
      <div class="reviews-list">
        ${
          state.reviews.length
            ? state.reviews.map(createReviewCard).join("")
            : `
              <p class="reviews-list__empty">
                No reviews yet.
              </p>
            `
        }
      </div>
    </div>
  `;
}

// შეფასებების დაწერის ღილაკი

function createWriteReviewButton() {
  if (!localStorage.getItem("accessToken")) {
    return `
      <div class="reviews-panel__login-notice">
        <p>
          Please <a href="../../profile/login/login.html#login">login</a> to write a review.
        </p>
      </div>
    `;
  }

  const label = state.ownReview ? "Edit Your Review" : "Write a Review";

  return `
    <button
      class="write-review-button"
      type="button"
      data-write-review
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9"></path>
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
      </svg>

      ${label}
    </button>
  `;
}

// შეფასების ქარდი

function createReviewCard(review) {
  const name = getReviewName(review);

  const avatar = getReviewAvatar(review);

  const own = isOwnReview(review);

  const rate = getReviewRate(review);

  const date = formatDate(review.createdAt ?? review.date ?? review.updatedAt);

  return `
    <article
      class="
        review-card
        ${own ? "is-own-review" : ""}
      "
    >
      <div class="review-card__person">

        ${
          avatar
            ? `
              <img
                class="review-card__avatar"
                src="${escapeHtml(avatar)}"
                alt="${escapeHtml(name)}"
              />
            `
            : `
              <span
                class="
                  review-card__avatar
                  review-card__avatar--initial
                "
              >
                ${escapeHtml(getInitial(name))}
              </span>
            `
        }

        <div>
          <div class="review-card__name-row">

            <h4>
              ${escapeHtml(name)}
            </h4>

            ${
              own
                ? `
                  <span class="review-card__you">
                    You
                  </span>
                `
                : ""
            }
          </div>

          <time>
            ${escapeHtml(date)}
          </time>
        </div>
      </div>

      <div
        class="review-card__stars"
        aria-label="${rate.toFixed(1)} out of 5 stars"
      >
        ${createRatingStars(rate, 16)}
      </div>
    </article>
  `;
}

// მსგავსი პროდუქცია

function renderRelatedProducts() {
  const grid = page?.querySelector("[data-related-products]");

  if (!grid) {
    return;
  }

  if (state.relatedLoading) {
    grid.innerHTML = `
      <p class="related-products__status">
        Loading related products…
      </p>
    `;

    return;
  }

  if (state.relatedError) {
    grid.innerHTML = `
      <p class="related-products__status">
        ${escapeHtml(state.relatedError)}
      </p>
    `;

    return;
  }

  if (!state.relatedProducts.length) {
    grid.innerHTML = `
      <p class="related-products__status">
        No related products available.
      </p>
    `;

    return;
  }

  grid.innerHTML = state.relatedProducts
    .map((product) => createProductCard(product))
    .join("");
}

// პროდუქციის ჩატვირთვა

async function loadProduct() {
  const response = await getProductById(state.productId);

  const product = unwrapData(response);

  if (!product || !validId(product.id ?? state.productId)) {
    throw new Error("Invalid product response.");
  }

  state.product = product;

  state.images = extractImages(product);

  state.selectedImage = state.images[0] || "";

  state.specifications = extractSpecifications(product);
}

// შეფასებების ჩატვირთვა

async function loadReviews() {
  state.reviewsError = "";

  try {
    const response = await getProductReviews(state.productId);

    const data = unwrapData(response);

    if (!data) {
      state.reviews = [];
      state.totalReviews = 0;
      state.ownReview = null;

      return;
    }

    const items = Array.isArray(data) ? data : data.items;

    if (!Array.isArray(items)) {
      throw new Error("Invalid reviews response.");
    }

    state.reviews = items;

    state.totalReviews = Number(data.totalCount ?? items.length);

    state.ownReview = items.find(isOwnReview) ?? null;
  } catch (error) {
    console.error("Could not load reviews:", error);

    state.reviews = [];
    state.totalReviews = 0;
    state.ownReview = null;

    state.reviewsError = error.message || "Could not load reviews.";
  }
}

// ყველა პროდუქტის მიღება

async function getAllProducts() {
  const products = [];
  const seen = new Set();

  let pageNumber = 1;

  while (pageNumber <= 20) {
    const response = await getProducts({
      Take: 50,
      Page: pageNumber,
    });

    const data = unwrapData(response);

    const items = Array.isArray(data) ? data : data?.items;

    if (!Array.isArray(items)) {
      throw new Error("Invalid products response.");
    }

    let added = 0;

    for (const product of items) {
      const id = Number(product?.id);

      if (!validId(id) || seen.has(id)) {
        continue;
      }

      seen.add(id);

      products.push(product);

      added++;
    }

    if (Array.isArray(data) || !data?.hasMore) {
      break;
    }

    if (added === 0) {
      break;
    }

    pageNumber++;
  }

  return products;
}

// მსგავსი პროდუქციის ჩატვირთვა

async function loadRelatedProducts() {
  state.relatedLoading = true;
  state.relatedError = "";

  renderRelatedProducts();

  try {
    const products = await getAllProducts();

    const currentId = Number(state.productId);

    const currentCategoryId = getCategoryId();

    const currentCategoryName = normalizeCategory(getCategoryName());

    const otherProducts = products.filter(
      (product) => Number(product.id) !== currentId,
    );

    const sameCategory = otherProducts.filter((product) => {
      const categoryId = product?.category?.id ?? product?.categoryId;

      const categoryName = normalizeCategory(
        product?.category?.name ?? product?.categoryName ?? product?.category,
      );

      if (currentCategoryId != null && categoryId != null) {
        return String(categoryId) === String(currentCategoryId);
      }

      return Boolean(
        currentCategoryName && categoryName === currentCategoryName,
      );
    });

    const selected = [...sameCategory];

    for (const product of otherProducts) {
      if (selected.length >= 4) {
        break;
      }

      if (selected.some((item) => Number(item.id) === Number(product.id))) {
        continue;
      }

      selected.push(product);
    }

    state.relatedProducts = selected.slice(0, 4);
  } catch (error) {
    console.error("Could not load related products:", error);

    state.relatedProducts = [];

    state.relatedError = error.message || "Could not load related products.";
  } finally {
    state.relatedLoading = false;

    renderRelatedProducts();
  }
}

// რაოდენობა

function updateQuantityControls() {
  const value = page?.querySelector("[data-quantity-value]");

  const minus = page?.querySelector("[data-quantity-minus]");

  const plus = page?.querySelector("[data-quantity-plus]");

  const stock = getStock();

  if (value) {
    value.textContent = String(state.quantity);
  }

  if (minus) {
    minus.disabled = state.quantity <= 1;
  }

  if (plus) {
    plus.disabled = stock <= 0 || state.quantity >= stock;
  }
}

// კალათში დამატება

async function addMainProductToCart(button) {
  if (!state.product || button.disabled) {
    return;
  }

  if (!localStorage.getItem("accessToken")) {
    sessionStorage.setItem(
      "stepTechAuthError",
      "Unauthorized! login and try again.",
    );

    window.location.href = "/profile/login/login.html#login";
    return;
  }

  const label = button.querySelector("span");

  const originalLabel = label?.textContent || "Add to Cart";

  button.disabled = true;

  if (label) {
    label.textContent = "Adding…";
  }

  try {
    await addToCart(state.productId, state.quantity);

    document.dispatchEvent(new CustomEvent("cart:updated"));

    showToast("Product added to cart successfully!");
  } catch (error) {
    showToast(error.message || "Could not add product to cart.", "error");
  } finally {
    button.disabled = getStock() <= 0;

    if (label) {
      label.textContent = originalLabel;
    }
  }
}

// რჩეულები

async function toggleFavorite(button) {
  if (!state.product || button.disabled) {
    return;
  }

  const nextState = !Boolean(state.product.isFavorite);

  button.disabled = true;

  try {
    if (nextState) {
      await addToFavorites(state.productId);
    } else {
      await removeFromFavorites(state.productId);
    }

    state.product.isFavorite = nextState;

    button.classList.toggle("is-favorite", nextState);

    button.setAttribute("aria-pressed", String(nextState));

    button.setAttribute(
      "aria-label",
      nextState ? "Remove from favorites" : "Add to favorites",
    );

    button
      .querySelector("svg")
      ?.setAttribute("fill", nextState ? "currentColor" : "none");

    document.dispatchEvent(
      new CustomEvent("favorites:updated", {
        detail: {
          productId: state.productId,

          isFavorite: nextState,
        },
      }),
    );

    showToast(nextState ? "Added to favorites!" : "Removed from favorites!");
  } catch (error) {
    showToast(error.message || "Could not update favorites.", "error");
  } finally {
    button.disabled = false;
  }
}

// პროდუქციის ფოტოს შეცვლა

function selectImage(index) {
  const image = state.images[index];

  if (!image) {
    return;
  }

  state.selectedImage = image;

  const mainImage = page?.querySelector("[data-main-product-image]");

  if (mainImage) {
    mainImage.src = image;
  }

  page?.querySelectorAll("[data-thumbnail]").forEach((button) => {
    const active = Number(button.dataset.thumbnail) === index;

    button.classList.toggle("is-active", active);

    button.setAttribute("aria-pressed", String(active));
  });
}

// ტაბები

function setActiveTab(tab) {
  if (!["description", "specifications", "reviews"].includes(tab)) {
    return;
  }

  state.activeTab = tab;

  renderActiveTab();
}

function jumpToTab(tab) {
  setActiveTab(tab);

  page?.querySelector(".product-tabs")?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}

// შეფასების ვარსკვლავის არჩევა

function renderReviewPicker() {
  if (!reviewPicker) {
    return;
  }

  reviewPicker.innerHTML = [1, 2, 3, 4, 5]
    .map(
      (rate) => `
          <button
            type="button"
            class="
              review-modal__star
              ${rate <= state.selectedReviewRate ? "is-selected" : ""}
            "
            data-review-rate="${rate}"
            aria-label="${rate} star${rate === 1 ? "" : "s"}"
            aria-pressed="${rate === state.selectedReviewRate}"
          >
            ${starSvg(24)}
          </button>
        `,
    )
    .join("");
}

// შეფასების გახსნა

function openReviewModal() {
  if (!localStorage.getItem("accessToken")) {
    showToast("Please sign in to write a review.", "error");

    return;
  }

  state.selectedReviewRate = state.ownReview
    ? Math.round(getReviewRate(state.ownReview))
    : 0;

  if (reviewModalTitle) {
    reviewModalTitle.textContent = state.ownReview
      ? "Edit Your Review"
      : "Write a Review";
  }

  if (reviewFormMessage) {
    reviewFormMessage.textContent = "";

    reviewFormMessage.hidden = true;
  }

  if (reviewSubmitButton) {
    reviewSubmitButton.textContent = state.ownReview
      ? "Update Review"
      : "Submit Review";
  }

  renderReviewPicker();

  if (reviewModal && !reviewModal.open) {
    reviewModal.showModal();
  }
}

// შეფასების დახურვა

function closeReviewModal() {
  if (reviewModal?.open && !state.submittingReview) {
    reviewModal.close();
  }
}

// შეფასების შემდეგ გადატვირთვა

async function refreshProductAndReviews() {
  const [productResponse] = await Promise.all([
    getProductById(state.productId),

    loadReviews(),
  ]);

  const product = unwrapData(productResponse);

  if (product) {
    state.product = product;
  }

  state.images = extractImages(state.product);

  if (!state.images.includes(state.selectedImage)) {
    state.selectedImage = state.images[0] || "";
  }

  state.specifications = extractSpecifications(state.product);

  renderProductPage();
}

// შეფასების გაგზავნა

async function submitReview() {
  if (state.submittingReview) {
    return;
  }

  const rate = Number(state.selectedReviewRate);

  if (!Number.isInteger(rate) || rate < 1 || rate > 5) {
    if (reviewFormMessage) {
      reviewFormMessage.textContent = "Please select a rating from 1 to 5.";

      reviewFormMessage.hidden = false;
    }

    return;
  }

  state.submittingReview = true;

  if (reviewSubmitButton) {
    reviewSubmitButton.disabled = true;

    reviewSubmitButton.textContent = "Submitting…";
  }

  if (reviewFormMessage) {
    reviewFormMessage.textContent = "";

    reviewFormMessage.hidden = true;
  }

  try {
    if (state.ownReview && validId(state.ownReview.id)) {
      await updateReview(Number(state.ownReview.id), rate);
    } else {
      await createReview(state.productId, rate);
    }

    state.activeTab = "reviews";

    reviewModal?.close();

    await refreshProductAndReviews();

    showToast("Review submitted successfully!");
  } catch (error) {
    if (reviewFormMessage) {
      reviewFormMessage.textContent = error.message || "Could not save review.";

      reviewFormMessage.hidden = false;
    }
  } finally {
    state.submittingReview = false;

    if (reviewSubmitButton) {
      reviewSubmitButton.disabled = false;

      reviewSubmitButton.textContent = state.ownReview
        ? "Update Review"
        : "Submit Review";
    }
  }
}

// პროდუქციის გვერდის დაკლიკების მოქმედებები

page?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  // მინიატურაზე დაჭერის დამუშავება და მთავარი ფოტოს შეცვლა
  const thumbnail = event.target.closest("[data-thumbnail]");

  if (thumbnail) {
    selectImage(Number(thumbnail.dataset.thumbnail));

    return;
  }

  // რაოდენობის შემცირება -
  if (event.target.closest("[data-quantity-minus]")) {
    state.quantity = Math.max(1, state.quantity - 1);

    updateQuantityControls();

    return;
  }

  // რაოდენობის მომატება +
  if (event.target.closest("[data-quantity-plus]")) {
    const stock = getStock();

    state.quantity = Math.min(Math.max(1, stock), state.quantity + 1);

    updateQuantityControls();

    return;
  }

  // კალათში დამატება
  const addButton = event.target.closest("[data-main-add-to-cart]");

  if (addButton) {
    addMainProductToCart(addButton);

    return;
  }

  // რჩეულები
  const favoriteButton = event.target.closest("[data-main-favorite]");

  if (favoriteButton) {
    toggleFavorite(favoriteButton);

    return;
  }

  // ტაბი
  const tabButton = event.target.closest("[data-tab]");

  if (tabButton) {
    setActiveTab(tabButton.dataset.tab);

    return;
  }

  // შეფასების ლინკები
  const jumpButton = event.target.closest("[data-tab-jump]");

  if (jumpButton) {
    jumpToTab(jumpButton.dataset.tabJump);

    return;
  }

  // შეფასების დაწერა
  if (event.target.closest("[data-write-review]")) {
    openReviewModal();
  }
});

// შეფასების ფანჯარაში ვარსკვლავების არჩევისა და დახურვის ღილაკების მართვა

reviewModal?.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const starButton = event.target.closest("[data-review-rate]");

  if (starButton) {
    state.selectedReviewRate = Number(starButton.dataset.reviewRate);

    renderReviewPicker();

    return;
  }

  if (
    event.target.closest("[data-review-modal-close]") ||
    event.target.closest("[data-review-cancel]")
  ) {
    closeReviewModal();
  }
});

// შეფასების გაგზავნისას ფანჯრის Escape ღილაკით დახურვის დაბლოკვა

reviewModal?.addEventListener("cancel", (event) => {
  if (state.submittingReview) {
    event.preventDefault();
  }
});

// შეფასების ფორმის გაგზავნის დამუშავება

reviewForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  submitReview();
});

// პროდუქტის გვერდის ინიციალიზაცია და მონაცემების ჩატვირთვა

async function init() {
  await Promise.allSettled([loadHeader(), loadFooter()]);

  const params = new URLSearchParams(window.location.search);

  const productId = Number(params.get("id"));

  if (!validId(productId)) {
    renderError("A valid product ID was not provided.");

    return;
  }

  state.productId = productId;

  try {
    await Promise.all([loadProduct(), loadReviews()]);

    renderProductPage();

    loadRelatedProducts();
  } catch (error) {
    console.error("Could not load product:", error);

    renderError(error.message || "Could not load this product.");
  }
}

init();

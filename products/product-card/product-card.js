import { showNotification } from "../../header/header.js";
import { addToCart } from "../../api/cart.js";
import { addToFavorites, removeFromFavorites } from "../../api/favorites.js";
import {
  getProductReviews,
  createReview,
  updateReview,
  deleteReview,
} from "../../api/reviews.js";
import { getProductById } from "../../api/products.js";

// --------------------------------
// HELPERS
// --------------------------------

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function validId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function normalizeRating(value) {
  const rating = Number(value);

  return Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0;
}

function createStars(value) {
  const filledStars = Math.round(normalizeRating(value));

  return Array.from({ length: 5 }, (_, index) => {
    const filled = index < filledStars;

    return `
      <svg
        class="product-card__star ${filled ? "filled" : ""}"
        xmlns="http://www.w3.org/2000/svg"
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="${filled ? "currentColor" : "none"}"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14
          18.18 21.02 12 17.77 5.82 21.02
          7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
      </svg>
    `;
  }).join("");
}

// --------------------------------
// ADD TO CART
// --------------------------------

const pendingProducts = new Set();

document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element)) return;

  const button = event.target.closest(".product-card [data-add-to-cart]");

  if (!button || button.disabled) return;

  const productId = Number(button.dataset.addToCart);

  if (!validId(productId) || pendingProducts.has(productId)) return;

  if (!localStorage.getItem("accessToken")) {
    sessionStorage.setItem(
      "stepTechAuthError",
      "Unauthorized! login and try again.",
    );

    window.location.href = "/profile/login/login.html#login";
    return;
  }

  const card = button.closest(".product-card");
  const message = card.querySelector("[data-cart-message]");
  const label = button.querySelector("span");
  const originalLabel = label?.textContent;

  pendingProducts.add(productId);
  button.disabled = true;

  if (label) label.textContent = "Adding…";

  if (message) {
    message.hidden = true;
    message.textContent = "";
  }

  try {
    await addToCart(productId, 1);

    showNotification("Item added to cart!");

    document.dispatchEvent(new CustomEvent("cart:updated"));
  } catch (error) {
    showNotification(error.message || "Could not add product.", "error");
  } finally {
    pendingProducts.delete(productId);
    button.disabled = card.dataset.outOfStock === "true";

    if (label) label.textContent = originalLabel;
  }
});

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;

  const button = event.target.closest(".product-card [data-quick-view]");

  if (!button || button.disabled) return;

  const productId = Number(button.dataset.quickView);

  if (!validId(productId)) return;

  window.location.href = `/products/individual-products/individual-product.html?id=${productId}`;
});

// --------------------------------
// FAVORITES
// --------------------------------

const pendingFavorites = new Set();
const favoriteStates = new Map();

function updateFavoriteButtons(productId, isFavorite) {
  document
    .querySelectorAll(`.product-card [data-wishlist="${productId}"]`)
    .forEach((button) => {
      button.dataset.isFavorite = String(isFavorite);
      button.setAttribute("aria-pressed", String(isFavorite));
      button.setAttribute(
        "aria-label",
        isFavorite ? "Remove from favorites" : "Add to favorites",
      );

      button.classList.toggle("is-favorite", isFavorite);
      button
        .querySelector("svg")
        ?.setAttribute("fill", isFavorite ? "currentColor" : "none");
    });
}

document.addEventListener("favorites:updated", (event) => {
  const { productId, isFavorite } = event.detail || {};

  if (!validId(productId)) return;

  favoriteStates.set(productId, Boolean(isFavorite));
  updateFavoriteButtons(productId, Boolean(isFavorite));
});

document.addEventListener("click", async (event) => {
  if (!(event.target instanceof Element)) return;

  const button = event.target.closest(".product-card [data-wishlist]");

  if (!button || button.disabled) return;

  const productId = Number(button.dataset.wishlist);

  if (!validId(productId) || pendingFavorites.has(productId)) return;

  const nextState = button.dataset.isFavorite !== "true";
  const message = button
    .closest(".product-card")
    .querySelector("[data-favorite-message]");

  pendingFavorites.add(productId);
  button.disabled = true;

  if (message) message.hidden = true;

  try {
    if (nextState) {
      await addToFavorites(productId);
    } else {
      await removeFromFavorites(productId);
    }

    document.dispatchEvent(
      new CustomEvent("favorites:updated", {
        detail: { productId, isFavorite: nextState },
      }),
    );

    document.dispatchEvent(
      new CustomEvent("favorites:notify", {
        detail: {
          message: nextState
            ? "Added to favorites!"
            : "Removed from favorites!",
        },
      }),
    );
  } catch (error) {
    if (message) {
      message.textContent = error.message || "Could not update favorites.";
      message.hidden = false;
    }
  } finally {
    pendingFavorites.delete(productId);
    button.disabled = false;
  }
});

// --------------------------------
// REVIEW OWNERSHIP
// --------------------------------

// რას აკეთებს: ტოკენიდან კითხულობს მომხმარებლის ID-სა და email-ს.
// როგორ აკეთებს: JWT-ის payload-ს შიფრავს UI-ისთვის.
// რეალურ უფლებებს ყველა მოთხოვნაზე backend ამოწმებს.

function getCurrentUser() {
  const token = localStorage.getItem("accessToken");

  if (!token) return null;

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

function isOwnReview(review) {
  const user = getCurrentUser();

  if (!user || !review.user) return false;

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

// --------------------------------
// REVIEWS POPUP
// --------------------------------

// რას აკეთებს: ქმნის ერთ საერთო reviews popup-ს ყველა ბარათისთვის.
// როგორ აკეთებს: native dialog-ში აჩვენებს შეფასებების სიას,
// შეფასების ფორმასა და საკუთარი შეფასების მართვის ღილაკებს.

let reviewsDialog;
let reviewsState;
let reviewsVersion = 0;
let reviewsBusy = false;
let reviewsOpener;

function ensureReviewsDialog() {
  if (reviewsDialog) return;

  reviewsDialog = document.createElement("dialog");
  reviewsDialog.className = "reviews-dialog";
  reviewsDialog.setAttribute("aria-labelledby", "reviews-dialog-title");

  document.body.append(reviewsDialog);

  reviewsDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;

    if (event.target.closest("[data-reviews-close]")) {
      if (!reviewsBusy) reviewsDialog.close();
      return;
    }

    if (event.target.closest("[data-reviews-retry]")) {
      loadReviews();
      return;
    }

    const editButton = event.target.closest("[data-review-edit]");

    if (editButton && !reviewsBusy) {
      const review = reviewsState.items.find(
        (item) => String(item.id) === editButton.dataset.reviewEdit,
      );

      if (!review || !isOwnReview(review)) return;

      reviewsState.editingId = Number(review.id);
      reviewsState.rate = String(review.rating);
      reviewsState.message = "";
      renderReviewsDialog();

      reviewsDialog.querySelector("[data-review-rate]")?.focus();
      return;
    }

    if (event.target.closest("[data-review-cancel-edit]") && !reviewsBusy) {
      reviewsState.editingId = null;
      reviewsState.rate = "";
      reviewsState.message = "";
      renderReviewsDialog();
      return;
    }

    const deleteButton = event.target.closest("[data-review-delete]");

    if (deleteButton && !reviewsBusy) {
      const review = reviewsState.items.find(
        (item) => String(item.id) === deleteButton.dataset.reviewDelete,
      );

      if (review && isOwnReview(review)) {
        saveReviewChange("delete");
      }
    }
  });

  reviewsDialog.addEventListener("change", (event) => {
    if (
      event.target instanceof Element &&
      event.target.matches("[data-review-rate]")
    ) {
      reviewsState.rate = event.target.value;
    }
  });

  reviewsDialog.addEventListener("submit", (event) => {
    if (!event.target.matches("[data-review-form]")) return;

    event.preventDefault();

    if (!reviewsBusy) saveReviewChange("save");
  });

  reviewsDialog.addEventListener("cancel", (event) => {
    if (reviewsBusy) event.preventDefault();
  });

  reviewsDialog.addEventListener("close", () => {
    reviewsVersion++;
    reviewsOpener?.focus();
  });
}

function renderReviewsDialog() {
  const state = reviewsState;
  const signedIn = Boolean(localStorage.getItem("accessToken"));
  const ownReview = state.items.find(isOwnReview);

  const list = state.items
    .map((review) => {
      const name =
        [review.user?.firstName, review.user?.lastName]
          .filter(Boolean)
          .join(" ") || "Customer";

      const date = new Date(review.createdAt);
      const dateLabel = Number.isNaN(date.getTime())
        ? ""
        : date.toLocaleDateString();

      const own = isOwnReview(review);
      const reviewId = Number(review.id);

      return `
        <li class="reviews-dialog__review">
          <div class="reviews-dialog__review-header">
            <strong>${escapeHtml(name)}${own ? " (You)" : ""}</strong>
            <span>${escapeHtml(dateLabel)}</span>
          </div>

          <div
            class="product-card__stars"
            aria-label="${normalizeRating(review.rating)} out of 5 stars"
          >
            ${createStars(review.rating)}
          </div>

          <span>${normalizeRating(review.rating).toFixed(1)} / 5</span>

          ${
            own && validId(reviewId)
              ? `
                <div class="reviews-dialog__review-actions">
                  <button
                    type="button"
                    data-review-edit="${reviewId}"
                    ${reviewsBusy ? "disabled" : ""}
                  >Edit rating</button>

                  <button
                    type="button"
                    data-review-delete="${reviewId}"
                    ${reviewsBusy ? "disabled" : ""}
                  >Delete rating</button>
                </div>
              `
              : ""
          }
        </li>
      `;
    })
    .join("");

  reviewsDialog.setAttribute("aria-busy", String(state.loading || reviewsBusy));

  reviewsDialog.innerHTML = `
    <div class="reviews-dialog__header">
      <div>
        <h2 id="reviews-dialog-title">Reviews</h2>
        <p>${escapeHtml(state.title)}</p>
      </div>

      <button
        type="button"
        class="reviews-dialog__close"
        data-reviews-close
        aria-label="Close reviews"
        ${reviewsBusy ? "disabled" : ""}
      >×</button>
    </div>

    <div class="reviews-dialog__content">
      ${
        state.loading
          ? '<p role="status">Loading reviews…</p>'
          : state.error
            ? `
              <p role="status">${escapeHtml(state.error)}</p>
              <button type="button" data-reviews-retry>Retry</button>
            `
            : `
              <p>${state.totalCount} ratings</p>

              ${
                state.items.length
                  ? `<ul class="reviews-dialog__list">${list}</ul>`
                  : "<p>No ratings available.</p>"
              }

              ${
                state.hasMore
                  ? "<p>Showing the reviews returned on the first page.</p>"
                  : ""
              }

              ${
                !signedIn
                  ? "<p>Sign in to add or manage your rating.</p>"
                  : ownReview && state.editingId === null
                    ? "<p>Use Edit rating or Delete rating to manage your rating.</p>"
                    : `
                      <form class="reviews-dialog__form" data-review-form>
                        <label for="review-rate">
                          ${state.editingId ? "Edit your rating" : "Your rating"}
                        </label>

                        <select
                          id="review-rate"
                          data-review-rate
                          required
                          ${reviewsBusy ? "disabled" : ""}
                        >
                          <option value="">Select a rating</option>
                          ${[1, 2, 3, 4, 5]
                            .map(
                              (rate) => `
                                <option
                                  value="${rate}"
                                  ${state.rate === String(rate) ? "selected" : ""}
                                >${rate} / 5</option>
                              `,
                            )
                            .join("")}
                        </select>

                        <button
                          type="submit"
                          ${reviewsBusy ? "disabled" : ""}
                        >
                          ${
                            reviewsBusy
                              ? "Saving…"
                              : state.editingId
                                ? "Update rating"
                                : "Add rating"
                          }
                        </button>

                        ${
                          state.editingId
                            ? `
                              <button
                                type="button"
                                data-review-cancel-edit
                                ${reviewsBusy ? "disabled" : ""}
                              >Cancel edit</button>
                            `
                            : ""
                        }
                      </form>
                    `
              }
            `
      }

      <p role="status" aria-live="polite">${escapeHtml(state.message)}</p>
    </div>
  `;
}

// --------------------------------
// LOAD REVIEWS
// --------------------------------

// რას აკეთებს: იღებს გახსნილი პროდუქტის შეფასებებს.
// როგორ აკეთებს: getProductReviews-ს გადასცემს productId-ს.
// იღებს პირდაპირ paginated პასუხს ან data-ში მოთავსებულ პასუხს.

async function loadReviews() {
  if (!reviewsState || reviewsBusy) return;

  const state = reviewsState;
  const version = ++reviewsVersion;

  state.loading = true;
  state.error = "";
  renderReviewsDialog();

  try {
    const response = await getProductReviews(state.productId);

    if (version !== reviewsVersion || !reviewsDialog.open) return;

    const data = response?.data ?? response;

    if (!data || !Array.isArray(data.items)) {
      throw new Error("Invalid reviews response.");
    }

    state.items = data.items;
    state.totalCount = Number(data.totalCount ?? data.items.length);
    state.hasMore = Boolean(data.hasMore);
  } catch (error) {
    if (version !== reviewsVersion || !reviewsDialog.open) return;

    state.error = error.message || "Could not load reviews.";
  } finally {
    if (version === reviewsVersion && reviewsDialog.open) {
      state.loading = false;
      renderReviewsDialog();
    }
  }
}

// --------------------------------
// SAVE, UPDATE, DELETE REVIEW
// --------------------------------

// რას აკეთებს: ქმნის, ანახლებს ან შლის შეფასებას.
// როგორ აკეთებს: შესაბამის API ფუნქციას იძახებს,
// შემდეგ თავიდან ტვირთავს შეფასებებსა და პროდუქტის საშუალო rating-ს.

async function saveReviewChange(action) {
  if (reviewsBusy || reviewsState.loading || reviewsState.error) return;

  const state = reviewsState;

  if (!localStorage.getItem("accessToken")) {
    state.message = "Please sign in first.";
    renderReviewsDialog();
    return;
  }

  const rate = Number(state.rate);

  if (action === "save" && (!Number.isInteger(rate) || rate < 1 || rate > 5)) {
    state.message = "Select a rating from 1 to 5.";
    renderReviewsDialog();
    return;
  }

  reviewsBusy = true;
  state.message = "";
  renderReviewsDialog();

  let saved = false;

  try {
    if (action === "delete") {
      // Swagger-ის მიხედვით DELETE URL-ში productId იგზავნება.
      await deleteReview(state.productId);
    } else if (state.editingId !== null) {
      await updateReview(state.editingId, rate);
    } else {
      await createReview(state.productId, rate);
    }

    saved = true;
    state.editingId = null;
    state.rate = "";
    state.message = action === "delete" ? "Rating deleted." : "Rating saved.";
  } catch (error) {
    state.message = error.message || "Could not update your rating.";
  } finally {
    reviewsBusy = false;
    renderReviewsDialog();
  }

  if (!saved) return;

  // შეფასების ცვლილების შესახებ ვატყობინებთ სხვა სექციებსაც.
  let rating;

  try {
    const response = await getProductById(state.productId);
    const product = response?.data ?? response;

    if (!Number.isFinite(Number(product?.rating))) {
      throw new Error("Invalid product rating.");
    }

    rating = normalizeRating(product.rating);
    updateCardRatings(state.productId, rating);
  } catch (error) {
    console.error("Could not refresh product rating:", error);
    state.message += " The average rating could not be refreshed.";
  }

  document.dispatchEvent(
    new CustomEvent("reviews:updated", {
      detail: {
        productId: state.productId,
        ...(rating !== undefined ? { rating } : {}),
      },
    }),
  );

  await loadReviews();
}

// --------------------------------
// UPDATE RATINGS ON VISIBLE CARDS
// --------------------------------

const ratingStates = new Map();

function updateCardRatings(productId, rating) {
  ratingStates.set(productId, rating);

  document
    .querySelectorAll(`.product-card[data-product-id="${productId}"]`)
    .forEach((card) => {
      const stars = card.querySelector(".product-card__stars");
      const number = card.querySelector(".product-card__rating-number");

      if (stars) {
        stars.innerHTML = createStars(rating);
        stars.setAttribute("aria-label", `${rating} out of 5 stars`);
      }

      if (number) number.textContent = rating.toFixed(1);
    });
}

// --------------------------------
// OPEN REVIEWS FROM PRODUCT CARD
// --------------------------------

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;

  const button = event.target.closest(".product-card [data-reviews]");

  if (!button || button.disabled || reviewsBusy) return;

  const productId = Number(button.dataset.reviews);

  if (!validId(productId)) return;

  ensureReviewsDialog();

  reviewsOpener = button;

  reviewsState = {
    productId,
    title:
      button.closest(".product-card").querySelector(".product-card__title")
        ?.textContent || "Product",
    items: [],
    totalCount: 0,
    hasMore: false,
    loading: true,
    error: "",
    message: "",
    editingId: null,
    rate: "",
  };

  renderReviewsDialog();

  if (!reviewsDialog.open) reviewsDialog.showModal();

  loadReviews();
});

// --------------------------------
// პროდუქტების ქარდის შექმნა
// --------------------------------

export function createProductCard(product) {
  const id = Number(product.id);

  const category = escapeHtml(
    typeof product.category === "object"
      ? product.category?.name
      : product.category,
  );

  const brand = escapeHtml(product.brand);
  const title = escapeHtml(product.title ?? product.name ?? "Product");
  const image = escapeHtml(product.image ?? product.imageUrl ?? "");

  const rating = normalizeRating(ratingStates.get(id) ?? product.rating);

  const price = Number(product.price || 0);
  const isNew = Boolean(product.isNew);

  const outOfStock =
    product.inStock === false ||
    (product.stock != null && Number(product.stock) <= 0);

  const isFavorite = favoriteStates.get(id) ?? Boolean(product.isFavorite);
  const invalidId = !validId(id);

  return `
    <article
      class="product-card"
      data-product-id="${id}"
      data-out-of-stock="${outOfStock}"
    >
      <div class="product-card__image-wrapper">
        <img
          class="product-card__image"
          src="${image}"
          alt="${title}"
          loading="lazy"
        />

      ${
        outOfStock
          ? '<span class="product-card__sold-out-badge">SOLD OUT</span>'
          : isNew
            ? '<span class="product-card__new-badge">NEW</span>'
            : ""
      }

        <div class="product-card__actions">
          <button
            class="product-card__action-button ${isFavorite ? "is-favorite" : ""}"
            type="button"
            aria-label="${isFavorite ? "Remove from favorites" : "Add to favorites"}"
            aria-pressed="${isFavorite}"
            data-is-favorite="${isFavorite}"
            data-wishlist="${id}"
            ${invalidId ? "disabled" : ""}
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
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12
                5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78
                7.78l1.06 1.06L12 21.23l7.78-7.78
                1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
          </button>

          <button
            class="product-card__action-button"
            type="button"
            aria-label="Quick view"
            data-quick-view="${id}"
            ${invalidId ? "disabled" : ""}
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
              <path d="M1 12s4-8 11-8 11 8 11 8-4
                8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
        </div>
      </div>

      <a
  class="product-card__body"
 href="/products/individual-products/individual-product.html?id=${id}"
  aria-label="View ${title}"
>
  <div class="product-card__meta">
    <span class="product-card__category">${category}</span>
    <span class="product-card__dot" aria-hidden="true"></span>
    <span class="product-card__brand">${brand}</span>
  </div>

  <h3 class="product-card__title">${title}</h3>

  <div class="product-card__rating">
    <div
      class="product-card__stars"
      aria-label="${rating} out of 5 stars"
    >
      ${createStars(rating)}
    </div>

    <span class="product-card__rating-number">
      ${rating.toFixed(1)}
    </span>
  </div>

  <p class="product-card__price">
    USD ${price.toLocaleString("en-US")}
  </p>
</a>

      <div class="product-card__footer">
        <button
          class="product-card__cart-button"
          type="button"
          data-add-to-cart="${id}"
          ${outOfStock || invalidId ? "disabled" : ""}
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
            <circle cx="9" cy="20" r="1"></circle>
            <circle cx="19" cy="20" r="1"></circle>
            <path d="M3 4h2l2.4 11.2a2 2 0 0 0
              2 1.6h7.7a2 2 0 0 0 2-1.6L21 8H6"></path>
          </svg>

          <span>${outOfStock ? "Out of stock" : "Add to Cart"}</span>
        </button>

        <p
          data-favorite-message
          role="status"
          aria-live="polite"
          hidden
        ></p>

        <p
          data-cart-message
          role="status"
          aria-live="polite"
          hidden
        ></p>
      </div>
    </article>
  `;
}

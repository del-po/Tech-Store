import { getProducts, getProductById } from "../../api/products.js";
import { createProductCard } from "../../products/product-card/product-card.js";

let productsPromise;
let productsToken;

const updatedRatings = new Map();
const ratingRequests = new Map();

// მთავარი გვერდის პროდუქტების მართვა

export function getHomeProducts() {
  const token = localStorage.getItem("accessToken");

  if (!productsPromise || token !== productsToken) {
    productsToken = token;

    const request = loadProducts();
    productsPromise = request;

    request.catch(() => {
      if (productsPromise === request) {
        productsPromise = undefined;
      }
    });
  }

  return productsPromise;
}

// API-დან პროდუქტების ყველა გვერდის ჩატვირთვა

async function loadProducts() {
  const products = [];
  const seenIds = new Set();

  let page = 1;
  let data;

  do {
    const result = await getProducts({
      Take: 20,
      Page: page,
    });

    data = result?.data;

    if (!data || !Array.isArray(data.items)) {
      throw new Error("Invalid products response.");
    }

    let added = 0;

    for (const product of data.items) {
      if (seenIds.has(product.id)) continue;

      seenIds.add(product.id);
      products.push(product);
      added++;
    }

    if (data.hasMore && added === 0) {
      throw new Error("Could not load the remaining product pages.");
    }

    page++;
  } while (data.hasMore);

  // უკვე განახლებულ rating-ს ძველი პასუხი არ გადააწერს.

  products.forEach((product) => {
    const id = Number(product.id);

    if (updatedRatings.has(id)) {
      product.rating = updatedRatings.get(id);
    }
  });

  return products;
}

// შეფასების ცვლილების შემდეგ პროდუქტების რეიტინგების განახლება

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

    // თუ პროდუქტები ჯერ არ ჩატვირთულა, loadProducts ამ მნიშვნელობას გამოიყენებს.

    const request = productsPromise;

    if (!request) return;

    const products = await request;

    if (ratingRequests.get(productId) !== version) return;

    const product = products.find((item) => Number(item.id) === productId);

    if (product) {
      product.rating = rating;
    }
  } catch (error) {
    console.error("Could not refresh homepage rating:", error);
  }
});

// Featured Products სექციაში Networking კატეგორიის ოთხი პროდუქტის ჩვენება

export async function initFeaturedProducts() {
  const grid = document.querySelector(".featured-products-grid");

  if (!grid || grid.dataset.loading === "true") return;

  grid.dataset.loading = "true";
  grid.setAttribute("aria-busy", "true");
  grid.textContent = "Loading featured products...";

  try {
    const products = await getHomeProducts();

    const featured = products
      .filter(
        (product) =>
          String(product.category?.name || "")
            .trim()
            .toLowerCase() === "networking",
      )
      .slice(0, 4);

    grid.innerHTML = featured
      .map((product) => createProductCard(product))
      .join("");

    // მარაგის ამოწურვის შემთხვევაში ვთიშავთ კალათაში დამატებას - default იყო ავტომატური ერორ შეტყობინება.

    grid.querySelectorAll("[data-add-to-cart]").forEach((button) => {
      const product = featured.find(
        (item) => String(item.id) === button.dataset.addToCart,
      );

      if (product && Number(product.stock) <= 0) {
        button.disabled = true;

        const label = button.querySelector("span");

        if (label) {
          label.textContent = "Out of stock";
        }
      }
    });

    if (!featured.length) {
      grid.textContent = "No featured products available.";
    }
  } catch (error) {
    console.error("Could not load featured products:", error);

    const message = document.createElement("p");
    message.setAttribute("role", "status");
    message.textContent = "Could not load featured products.";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry";
    retry.addEventListener("click", initFeaturedProducts);

    grid.replaceChildren(message, retry);
  } finally {
    grid.dataset.loading = "false";
    grid.setAttribute("aria-busy", "false");
  }
}

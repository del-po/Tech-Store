import { getProducts, getProductById } from "../../api/products.js";
import { getCategories } from "../../api/categories.js";
import { createProductCard } from "../product-card/product-card.js";

// --------------------------------
// GET PRODUCTS FROM BACKEND
// --------------------------------

async function getAllProducts() {
  const products = [];
  const seenIds = new Set();

  let page = 1;
  let data;

  do {
    const result = await getProducts({
      Take: 10,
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

  return products.map((product) => ({
    id: product.id,
    category: String(product.category?.name || ""),
    categoryId: product.category?.id,
    brand: String(product.brand || ""),
    title: String(product.name || "Product"),
    model: String(product.model || ""),
    rating: Number(product.rating || 0),
    price: Number(product.price || 0),
    image: String(product.imageUrl || ""),
    stock: Number(product.stock || 0),
    inStock: Number(product.stock || 0) > 0,
    isFavorite: Boolean(product.isFavorite),
    createdAt: product.createdAt,
  }));
}

function normalizeCategory(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// --------------------------------
// INITIALIZE
// --------------------------------

export function initProductsGallery() {
  const grid = document.querySelector("[data-products-grid]");
  const count = document.querySelector("[data-product-count]");

  const searchInput = document.querySelector("[data-product-search]");
  const searchTag = document.querySelector("[data-search-tag]");
  const searchTagLabel = document.querySelector("[data-search-tag-label]");
  const clearSearchButton = document.querySelector("[data-clear-search]");

  const inStockTag = document.querySelector("[data-in-stock-tag]");
  const clearInStockButton = document.querySelector("[data-clear-in-stock]");

  const priceTag = document.querySelector("[data-price-tag]");
  const priceTagLabel = document.querySelector("[data-price-tag-label]");
  const clearPriceButton = document.querySelector("[data-clear-price]");

  const brandContainer = document.querySelector("[data-brand-filters]");
  const brandTags = document.querySelector("[data-brand-tags]");

  const minPriceInput = document.querySelector("[data-price-min]");
  const maxPriceInput = document.querySelector("[data-price-max]");
  const inStockInput = document.querySelector("[data-in-stock]");
  const clearButton = document.querySelector("[data-clear-filters]");

  const categoryContainer = document.querySelector("[data-category-filters]");

  let categoryInputs = [];
  let brandInputs = [];

  const ratingButtons = document.querySelectorAll("[data-rating]");

  const filterSidebar = document.querySelector("[data-filter-sidebar]");
  const filterOverlay = document.querySelector("[data-filter-overlay]");
  const filterOpen = document.querySelector("[data-filter-open]");
  const filterClose = document.querySelector("[data-filter-close]");

  const sortButton = document.querySelector("[data-sort-button]");
  const sortMenu = document.querySelector("[data-sort-menu]");
  const sortLabel = document.querySelector("[data-sort-label]");
  const sortOptions = document.querySelectorAll("[data-sort]");

  const perPageButton = document.querySelector("[data-per-page-button]");
  const perPageMenu = document.querySelector("[data-per-page-menu]");
  const perPageLabel = document.querySelector("[data-per-page-label]");
  const perPageOptions = document.querySelectorAll("[data-per-page]");

  const paginationPages = document.querySelector("[data-pagination-pages]");
  const previousButton = document.querySelector("[data-page-prev]");
  const nextButton = document.querySelector("[data-page-next]");

  if (!grid || grid.dataset.galleryInitialized) return;

  grid.dataset.galleryInitialized = "true";

  // --------------------------------
  // STATE
  // --------------------------------

  const isLoggedIn = Boolean(localStorage.getItem("accessToken"));

  const state = {
    search: "",
    category: "",
    minRating: 0,
    minPrice: null,
    maxPrice: null,
    brands: [],
    inStock: false,
    sort: "",
    page: 1,
    perPage: isLoggedIn ? 8 : 10,
  };

  if (perPageLabel) {
    perPageLabel.textContent = `${state.perPage} / page`;
  }

  const urlParams = new URLSearchParams(window.location.search);

  const minPriceParam = urlParams.get("minPrice");
  const maxPriceParam = urlParams.get("maxPrice");

  state.minPrice = minPriceParam !== null ? Number(minPriceParam) : null;

  state.maxPrice = maxPriceParam !== null ? Number(maxPriceParam) : null;

  if (minPriceInput && state.minPrice !== null) {
    minPriceInput.value = state.minPrice;
  }

  if (maxPriceInput && state.maxPrice !== null) {
    maxPriceInput.value = state.maxPrice;
  }

  state.inStock = urlParams.get("inStock") === "true";

  if (inStockInput) {
    inStockInput.checked = state.inStock;
  }

  state.search = (urlParams.get("search") || "").trim();
  state.category = urlParams.get("category") || "";
  state.sort = urlParams.get("sort") || "";

  state.brands = [
    ...new Set(
      urlParams
        .getAll("brand")
        .map((brand) => brand.trim())
        .filter(Boolean),
    ),
  ];

  if (searchInput) {
    searchInput.value = state.search;
  }

  if (state.sort && sortLabel) {
    const selectedSort = [...sortOptions].find(
      (option) => option.dataset.sort === state.sort,
    );

    if (selectedSort) {
      sortLabel.textContent = selectedSort.textContent.trim();
    }
  }

  let products = [];
  let loading = true;
  let loadError = "";

  const updatedRatings = new Map();
  const ratingRequests = new Map();

  // --------------------------------
  // SEARCH / FILTER TAG HELPERS
  // --------------------------------

  function updateSearchTag() {
    if (searchTag) {
      searchTag.hidden = !state.search;
    }

    if (searchTagLabel) {
      searchTagLabel.textContent = state.search
        ? `Search: "${state.search}"`
        : "";
    }
  }

  function updateInStockTag() {
    if (inStockTag) {
      inStockTag.hidden = !state.inStock;
    }
  }

  function updatePriceTag() {
    const hasPrice = state.minPrice !== null || state.maxPrice !== null;

    if (priceTag) {
      priceTag.hidden = !hasPrice;
    }

    if (!priceTagLabel) return;

    if (state.minPrice !== null && state.maxPrice !== null) {
      priceTagLabel.textContent = `Price: $${state.minPrice} - $${state.maxPrice}`;
    } else if (state.minPrice !== null) {
      priceTagLabel.textContent = `Price: $${state.minPrice}+`;
    } else if (state.maxPrice !== null) {
      priceTagLabel.textContent = `Price: Up to $${state.maxPrice}`;
    } else {
      priceTagLabel.textContent = "";
    }
  }

  // --------------------------------
  // BRAND HELPERS
  // --------------------------------

  function syncBrandUrl() {
    const url = new URL(window.location.href);

    url.searchParams.delete("brand");

    state.brands.forEach((brand) => {
      url.searchParams.append("brand", brand);
    });

    window.history.replaceState(window.history.state, "", url);
  }

  function renderBrandTags() {
    if (!brandTags) return;

    brandTags.replaceChildren();

    brandTags.hidden = state.brands.length === 0;

    state.brands.forEach((brand) => {
      const tag = document.createElement("div");

      tag.className = "products-search-tag";

      const label = document.createElement("span");

      label.textContent = brand;

      const button = document.createElement("button");

      button.type = "button";
      button.dataset.clearBrand = brand;

      button.setAttribute("aria-label", `Clear ${brand} brand filter`);

      button.textContent = "×";

      tag.append(label, button);

      brandTags.appendChild(tag);
    });
  }

  function renderBrandFilters() {
    if (!brandContainer) return;

    brandContainer.setAttribute("aria-busy", "true");

    const brands = [
      ...new Set(
        products.map((product) => product.brand.trim()).filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));

    const brandByLowerCase = new Map(
      brands.map((brand) => [brand.toLowerCase(), brand]),
    );

    state.brands = [
      ...new Set(
        state.brands
          .map((brand) => brandByLowerCase.get(brand.toLowerCase()))
          .filter(Boolean),
      ),
    ];

    const fragment = document.createDocumentFragment();

    brands.forEach((brand) => {
      const label = document.createElement("label");

      label.className = "brand-filter-option";

      const input = document.createElement("input");

      input.type = "checkbox";
      input.name = "brand";
      input.value = brand;

      input.checked = state.brands.includes(brand);

      const box = document.createElement("span");

      box.className = "brand-filter-option__box";

      const name = document.createElement("span");

      name.className = "brand-filter-option__name";

      name.textContent = brand;

      label.append(input, box, name);

      fragment.appendChild(label);
    });

    if (!brands.length) {
      const message = document.createElement("p");

      message.textContent = "No brands available.";

      fragment.appendChild(message);
    }

    brandContainer.replaceChildren(fragment);

    brandContainer.setAttribute("aria-busy", "false");

    brandInputs = brandContainer.querySelectorAll('input[name="brand"]');

    syncBrandUrl();
    renderBrandTags();
  }

  // --------------------------------
  // SEARCH URL HELPERS
  // --------------------------------

  function syncHeaderSearch(value) {
    document
      .querySelectorAll('.site-header input[type="search"]')
      .forEach((input) => {
        input.value = value;
      });
  }

  function syncSearchUrl() {
    const url = new URL(window.location.href);

    if (state.search) {
      url.searchParams.set("search", state.search);
    } else {
      url.searchParams.delete("search");
    }

    window.history.replaceState(window.history.state, "", url);
  }

  // --------------------------------
  // LOAD PRODUCTS
  // --------------------------------

  async function loadProducts() {
    loading = true;
    loadError = "";

    renderProducts();

    try {
      products = await getAllProducts();

      products.forEach((product) => {
        const id = Number(product.id);

        if (updatedRatings.has(id)) {
          product.rating = updatedRatings.get(id);
        }
      });

      renderBrandFilters();
    } catch (error) {
      loadError = error.message || "Could not load products.";

      if (brandContainer) {
        brandContainer.setAttribute("aria-busy", "false");

        brandContainer.textContent = "Could not load brands.";
      }
    } finally {
      loading = false;

      renderProducts();
    }
  }

  // --------------------------------
  // UPDATE RATINGS AFTER REVIEW CHANGES
  // --------------------------------

  document.addEventListener("reviews:updated", async (event) => {
    if (!grid.isConnected) return;

    const productId = Number(event.detail?.productId);

    if (!Number.isSafeInteger(productId) || productId <= 0) {
      return;
    }

    const requestVersion = (ratingRequests.get(productId) || 0) + 1;

    ratingRequests.set(productId, requestVersion);

    let rating = event.detail?.rating;

    try {
      if (typeof rating !== "number" || !Number.isFinite(rating)) {
        const response = await getProductById(productId);

        const product = response?.data ?? response;

        if (
          product?.rating == null ||
          !Number.isFinite(Number(product.rating))
        ) {
          throw new Error("Invalid product rating.");
        }

        rating = Number(product.rating);
      }

      if (
        !grid.isConnected ||
        ratingRequests.get(productId) !== requestVersion
      ) {
        return;
      }

      updatedRatings.set(productId, rating);

      const product = products.find((item) => Number(item.id) === productId);

      if (product) {
        product.rating = rating;

        renderProducts();
      }
    } catch (error) {
      console.error("Could not refresh gallery rating:", error);
    }
  });

  // --------------------------------
  // LOAD CATEGORY FILTERS
  // --------------------------------

  async function loadCategoryFilters() {
    if (!categoryContainer) return;

    categoryContainer.setAttribute("aria-busy", "true");

    categoryContainer.textContent = "Loading categories...";

    try {
      const categories = await getCategories();

      if (!Array.isArray(categories)) {
        throw new Error("Invalid categories response.");
      }

      const selected = state.category
        ? categories.find(
            (category) =>
              String(category.id) === state.category ||
              normalizeCategory(category.name) ===
                normalizeCategory(state.category),
          )
        : null;

      if (selected) {
        state.category = String(selected.id);
      }

      const fragment = document.createDocumentFragment();

      categories.forEach((category) => {
        const label = document.createElement("label");

        label.className = "filter-category";

        const input = document.createElement("input");

        input.type = "radio";
        input.name = "category";

        input.value = String(category.id);

        input.checked = input.value === state.category;

        const circle = document.createElement("span");

        circle.className = "filter-category__circle";

        const name = document.createElement("span");

        name.className = "filter-category__name";

        name.textContent = category.name;

        const categoryCount = document.createElement("span");

        categoryCount.className = "filter-category__count";

        categoryCount.textContent = String(category.productCount ?? 0);

        label.append(input, circle, name, categoryCount);

        fragment.append(label);
      });

      if (!categories.length) {
        const message = document.createElement("p");

        message.textContent = "No categories available.";

        fragment.append(message);
      }

      categoryContainer.replaceChildren(fragment);

      categoryInputs = categoryContainer.querySelectorAll(
        'input[name="category"]',
      );

      renderProducts();
    } catch (error) {
      console.error("Could not load category filters:", error);

      const message = document.createElement("p");

      message.setAttribute("role", "status");

      message.textContent = "Could not load categories.";

      const retry = document.createElement("button");

      retry.type = "button";

      retry.textContent = "Retry";

      retry.addEventListener("click", loadCategoryFilters);

      categoryContainer.replaceChildren(message, retry);
    } finally {
      categoryContainer.setAttribute("aria-busy", "false");
    }
  }

  // --------------------------------
  // FILTER AND SORT PRODUCTS
  // --------------------------------

  function getFilteredProducts() {
    let result = [...products];

    if (state.search) {
      const search = state.search.toLowerCase();

      result = result.filter(
        (product) =>
          product.title.toLowerCase().includes(search) ||
          product.brand.toLowerCase().includes(search) ||
          product.category.toLowerCase().includes(search),
      );
    }

    if (state.category) {
      result = result.filter(
        (product) =>
          normalizeCategory(product.category) ===
            normalizeCategory(state.category) ||
          String(product.categoryId) === state.category,
      );
    }

    if (state.minRating) {
      result = result.filter((product) => product.rating >= state.minRating);
    }

    if (state.minPrice !== null) {
      result = result.filter((product) => product.price >= state.minPrice);
    }

    if (state.maxPrice !== null) {
      result = result.filter((product) => product.price <= state.maxPrice);
    }

    if (state.brands.length) {
      result = result.filter((product) => state.brands.includes(product.brand));
    }

    if (state.inStock) {
      result = result.filter((product) => product.inStock);
    }

    switch (state.sort) {
      case "price-low":
        result.sort((a, b) => a.price - b.price);
        break;

      case "price-high":
        result.sort((a, b) => b.price - a.price);
        break;

      case "name":
        result.sort((a, b) => a.title.localeCompare(b.title));
        break;

      case "rating":
        result.sort((a, b) => b.rating - a.rating);
        break;

      case "newest":
        result.sort(
          (a, b) =>
            (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
        );
        break;
    }

    return result;
  }

  // --------------------------------
  // RENDER PRODUCTS
  // --------------------------------

  function renderProducts() {
    updateSearchTag();
    updateInStockTag();
    updatePriceTag();
    renderBrandTags();

    grid.setAttribute("aria-busy", String(loading));

    if (loading || loadError) {
      grid.replaceChildren();

      const message = document.createElement("p");

      message.setAttribute("role", "status");

      message.textContent = loading ? "Loading products…" : loadError;

      grid.appendChild(message);

      if (count) {
        count.textContent = loading ? "Loading…" : "Products unavailable";
      }

      paginationPages?.replaceChildren();

      if (previousButton) {
        previousButton.disabled = true;
      }

      if (nextButton) {
        nextButton.disabled = true;
      }

      if (loadError) {
        const retry = document.createElement("button");

        retry.type = "button";

        retry.textContent = "Retry";

        retry.addEventListener("click", loadProducts);

        grid.appendChild(retry);
      }

      return;
    }

    const filteredProducts = getFilteredProducts();

    const totalPages = Math.max(
      1,
      Math.ceil(filteredProducts.length / state.perPage),
    );

    state.page = Math.min(state.page, totalPages);

    const start = (state.page - 1) * state.perPage;

    const pageProducts = filteredProducts.slice(start, start + state.perPage);

    grid.innerHTML = pageProducts
      .map((product) => createProductCard(product))
      .join("");

    grid.querySelectorAll("[data-add-to-cart]").forEach((button) => {
      const product = pageProducts.find(
        (item) => String(item.id) === button.dataset.addToCart,
      );

      if (product && !product.inStock) {
        button.disabled = true;

        const label = button.querySelector("span");

        if (label) {
          label.textContent = "Out of stock";
        }
      }
    });

    if (!pageProducts.length) {
      const message = document.createElement("p");

      message.setAttribute("role", "status");

      message.textContent = "No products match your filters.";

      grid.appendChild(message);
    }

    if (count) {
      count.textContent = `${filteredProducts.length} products`;
    }

    renderPagination(totalPages);
  }

  // --------------------------------
  // პროდუქციის დაყოფა გვერდებად
  // --------------------------------

  function renderPagination(totalPages) {
    paginationPages?.replaceChildren();

    if (paginationPages) {
      for (let page = 1; page <= totalPages; page++) {
        const button = document.createElement("button");

        button.type = "button";

        button.className = "pagination-page";

        button.textContent = String(page);

        if (page === state.page) {
          button.classList.add("is-active");

          button.setAttribute("aria-current", "page");
        }

        button.addEventListener("click", () => {
          state.page = page;

          renderProducts();

          document.querySelector(".products-gallery")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });

        paginationPages.appendChild(button);
      }
    }

    if (previousButton) {
      previousButton.disabled = state.page === 1;
    }

    if (nextButton) {
      nextButton.disabled = state.page === totalPages;
    }
  }

  previousButton?.addEventListener("click", () => {
    if (loading || loadError || state.page <= 1) {
      return;
    }

    state.page--;

    renderProducts();
  });

  nextButton?.addEventListener("click", () => {
    if (loading || loadError) {
      return;
    }

    const totalPages = Math.max(
      1,
      Math.ceil(getFilteredProducts().length / state.perPage),
    );

    if (state.page >= totalPages) {
      return;
    }

    state.page++;

    renderProducts();
  });

  // --------------------------------
  // SEARCH
  // --------------------------------

  searchInput?.addEventListener("input", () => {
    state.search = searchInput.value.trim();

    state.page = 1;

    syncHeaderSearch(searchInput.value);

    syncSearchUrl();

    renderProducts();
  });

  clearSearchButton?.addEventListener("click", (event) => {
    event.preventDefault();

    state.search = "";
    state.page = 1;

    if (searchInput) {
      searchInput.value = "";
    }

    syncHeaderSearch("");

    syncSearchUrl();

    renderProducts();

    searchInput?.focus();
  });

  // --------------------------------
  // CATEGORY
  // --------------------------------

  categoryContainer?.addEventListener("change", (event) => {
    const input = event.target;

    if (!(input instanceof Element)) {
      return;
    }

    if (!input.matches('input[name="category"]')) {
      return;
    }

    state.category = input.value;

    state.page = 1;

    const url = new URL(window.location.href);

    url.searchParams.set("category", state.category);

    window.history.replaceState(window.history.state, "", url);

    renderProducts();
  });

  // --------------------------------
  // RATING FILTER
  // --------------------------------

  ratingButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const alreadyActive = button.classList.contains("is-active");

      ratingButtons.forEach((item) => {
        item.classList.remove("is-active");
      });

      if (alreadyActive) {
        state.minRating = 0;
      } else {
        button.classList.add("is-active");

        state.minRating = Number(button.dataset.rating);
      }

      state.page = 1;

      renderProducts();
    });
  });

  // --------------------------------
  // PRICE
  // --------------------------------

  function readPrice(input) {
    if (input.value.trim() === "") {
      return null;
    }

    const value = Number(input.value);

    return Number.isFinite(value) ? value : null;
  }

  function syncPriceUrl() {
    const url = new URL(window.location.href);

    if (state.minPrice !== null) {
      url.searchParams.set("minPrice", state.minPrice);
    } else {
      url.searchParams.delete("minPrice");
    }

    if (state.maxPrice !== null) {
      url.searchParams.set("maxPrice", state.maxPrice);
    } else {
      url.searchParams.delete("maxPrice");
    }

    window.history.replaceState(window.history.state, "", url);
  }

  minPriceInput?.addEventListener("input", () => {
    state.minPrice = readPrice(minPriceInput);

    state.page = 1;

    syncPriceUrl();

    renderProducts();
  });

  maxPriceInput?.addEventListener("input", () => {
    state.maxPrice = readPrice(maxPriceInput);

    state.page = 1;

    syncPriceUrl();

    renderProducts();
  });

  clearPriceButton?.addEventListener("click", () => {
    state.minPrice = null;
    state.maxPrice = null;
    state.page = 1;

    if (minPriceInput) {
      minPriceInput.value = "";
    }

    if (maxPriceInput) {
      maxPriceInput.value = "";
    }

    syncPriceUrl();

    renderProducts();
  });

  // --------------------------------
  // BRAND
  // --------------------------------

  brandContainer?.addEventListener("change", (event) => {
    const input = event.target;

    if (!(input instanceof Element)) {
      return;
    }

    if (!input.matches('input[name="brand"]')) {
      return;
    }

    state.brands = [
      ...brandContainer.querySelectorAll('input[name="brand"]:checked'),
    ].map((item) => item.value);

    state.page = 1;

    syncBrandUrl();

    renderProducts();
  });

  brandTags?.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const button = event.target.closest("[data-clear-brand]");

    if (!button) return;

    const brand = button.dataset.clearBrand;

    state.brands = state.brands.filter((item) => item !== brand);

    state.page = 1;

    brandInputs.forEach((input) => {
      if (input.value === brand) {
        input.checked = false;
      }
    });

    syncBrandUrl();

    renderProducts();
  });

  // --------------------------------
  // AVAILABILITY
  // --------------------------------

  inStockInput?.addEventListener("change", () => {
    state.inStock = inStockInput.checked;

    state.page = 1;

    const url = new URL(window.location.href);

    if (state.inStock) {
      url.searchParams.set("inStock", "true");
    } else {
      url.searchParams.delete("inStock");
    }

    window.history.replaceState(window.history.state, "", url);

    renderProducts();
  });

  clearInStockButton?.addEventListener("click", () => {
    state.inStock = false;
    state.page = 1;

    if (inStockInput) {
      inStockInput.checked = false;
    }

    const url = new URL(window.location.href);

    url.searchParams.delete("inStock");

    window.history.replaceState(window.history.state, "", url);

    renderProducts();
  });

  // --------------------------------
  // CLEAR FILTERS
  // --------------------------------

  clearButton?.addEventListener("click", (event) => {
    event.preventDefault();

    state.search = "";
    state.category = "";
    state.minRating = 0;
    state.minPrice = null;
    state.maxPrice = null;
    state.brands = [];
    state.inStock = false;
    state.sort = "";
    state.page = 1;

    if (searchInput) {
      searchInput.value = "";
    }

    if (minPriceInput) {
      minPriceInput.value = "";
    }

    if (maxPriceInput) {
      maxPriceInput.value = "";
    }

    if (inStockInput) {
      inStockInput.checked = false;
    }

    syncHeaderSearch("");

    categoryInputs.forEach((input) => {
      input.checked = false;
    });

    brandInputs.forEach((input) => {
      input.checked = false;
    });

    ratingButtons.forEach((button) => {
      button.classList.remove("is-active");
    });

    if (sortLabel) {
      sortLabel.textContent = "Sort by";
    }

    sortMenu?.classList.remove("is-open");

    sortButton?.setAttribute("aria-expanded", "false");

    const url = new URL(window.location.href);

    url.searchParams.delete("category");

    url.searchParams.delete("search");

    url.searchParams.delete("sort");

    url.searchParams.delete("inStock");

    url.searchParams.delete("minPrice");

    url.searchParams.delete("maxPrice");

    url.searchParams.delete("brand");

    window.history.replaceState(window.history.state, "", url);

    renderProducts();
  });

  // --------------------------------
  // SORT
  // --------------------------------

  sortButton?.addEventListener("click", () => {
    if (!sortMenu) return;

    const open = sortMenu.classList.toggle("is-open");

    sortButton.setAttribute("aria-expanded", String(open));
  });

  sortOptions.forEach((option) => {
    option.addEventListener("click", () => {
      state.sort = option.dataset.sort;

      if (sortLabel) {
        sortLabel.textContent = option.textContent.trim();
      }

      const url = new URL(window.location.href);

      url.searchParams.set("sort", state.sort);

      window.history.replaceState(window.history.state, "", url);

      sortMenu?.classList.remove("is-open");

      sortButton?.setAttribute("aria-expanded", "false");

      state.page = 1;

      renderProducts();
    });
  });

  // --------------------------------
  // PRODUCTS PER PAGE
  // --------------------------------

  perPageButton?.addEventListener("click", () => {
    if (!perPageMenu) return;

    const open = perPageMenu.classList.toggle("is-open");

    perPageButton.setAttribute("aria-expanded", String(open));
  });

  perPageOptions.forEach((option) => {
    option.addEventListener("click", () => {
      const perPage = Number(option.dataset.perPage);

      if (!Number.isInteger(perPage) || perPage < 1) {
        return;
      }

      state.perPage = perPage;

      state.page = 1;

      if (perPageLabel) {
        perPageLabel.textContent = `${state.perPage} / page`;
      }

      perPageOptions.forEach((item) => {
        item.classList.remove("is-selected");
      });

      option.classList.add("is-selected");

      perPageMenu?.classList.remove("is-open");

      perPageButton?.setAttribute("aria-expanded", "false");

      renderProducts();
    });
  });

  // --------------------------------
  // MOBILE FILTER
  // --------------------------------

  let previousBodyOverflow = "";

  function openFilters() {
    if (!filterSidebar || !filterOverlay) {
      return;
    }

    if (filterSidebar.classList.contains("is-open")) {
      return;
    }

    previousBodyOverflow = document.body.style.overflow;

    filterSidebar.classList.add("is-open");

    filterOverlay.classList.add("is-open");

    filterOpen?.setAttribute("aria-expanded", "true");

    document.body.style.overflow = "hidden";
  }

  function closeFilters() {
    if (!filterSidebar?.classList.contains("is-open")) {
      return;
    }

    filterSidebar.classList.remove("is-open");

    filterOverlay?.classList.remove("is-open");

    filterOpen?.setAttribute("aria-expanded", "false");

    document.body.style.overflow = previousBodyOverflow;
  }

  filterOpen?.addEventListener("click", openFilters);

  filterClose?.addEventListener("click", closeFilters);

  filterOverlay?.addEventListener("click", closeFilters);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }

    closeFilters();

    sortMenu?.classList.remove("is-open");

    perPageMenu?.classList.remove("is-open");

    sortButton?.setAttribute("aria-expanded", "false");

    perPageButton?.setAttribute("aria-expanded", "false");
  });

  // --------------------------------
  // CLOSE DROPDOWNS OUTSIDE
  // --------------------------------

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    if (!event.target.closest(".sort-control")) {
      sortMenu?.classList.remove("is-open");

      sortButton?.setAttribute("aria-expanded", "false");
    }

    if (!event.target.closest(".per-page")) {
      perPageMenu?.classList.remove("is-open");

      perPageButton?.setAttribute("aria-expanded", "false");
    }
  });

  // --------------------------------
  // INITIAL LOAD
  // --------------------------------

  syncHeaderSearch(state.search);

  loadProducts();

  loadCategoryFilters();
}

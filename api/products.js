const API_KEY = "621bd916-caa0-46f9-b72c-daed068e1c90";

const PRODUCTS_URL = "https://shopapi.stepacademy.ge/api/products";

// API მოთხოვნების გაგზავნა, პასუხების დამუშავება და შეცდომების მართვა

async function productsRequest(
  path = "",
  { method = "GET", body, requiresAuth = false } = {},
) {
  const accessToken = localStorage.getItem("accessToken");

  if (requiresAuth && !accessToken) {
    throw new Error("Please sign in first.");
  }

  const headers = {
    Accept: "application/json",
    "X-STEP-KEY": API_KEY,
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const options = {
    method,
    headers,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${PRODUCTS_URL}${path}`, options);

  const text = await response.text();

  let data = null;

  if (text.trim()) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const fallback =
      response.status === 401
        ? "Authentication failed. Please sign in again."
        : response.status === 403
          ? "You do not have permission to perform this action."
          : response.status === 404
            ? "Product not found."
            : `Products request failed (${response.status}).`;

    const message =
      typeof data === "string"
        ? data
        : data?.detail || data?.message || data?.title;

    const error = new Error(message || fallback);

    error.status = response.status;
    error.errors = data?.errors || {};

    throw error;
  }

  return data;
}

// პროდუქტების API მოთხოვნებისთვის URL-ის პარამეტრების ფორმირება

function buildQuery(parameters = {}) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(parameters)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        query.append(key, String(item));
      }
    } else {
      query.set(key, String(value));
    }
  }

  const queryString = query.toString();

  return queryString ? `?${queryString}` : "";
}

// პროდუქტის ID-ის სისწორის შემოწმება

function validateProductId(productId) {
  const id = Number(productId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("A valid product ID is required.");
  }

  return id;
}

// პროდუქტების სიის მიღება სერვერიდან

export async function getProducts(parameters = {}) {
  return productsRequest(buildQuery(parameters));
}

// კონკრეტული პროდუქტის სრული ინფორმაციის მიღება სერვერიდან

export async function getProductById(productId) {
  const id = validateProductId(productId);

  return productsRequest(`/${id}`);
}

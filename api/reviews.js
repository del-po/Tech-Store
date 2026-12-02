const API_KEY = "621bd916-caa0-46f9-b72c-daed068e1c90";

const REVIEWS_URL = "https://shopapi.stepacademy.ge/api/reviews";

// შეფასებების API მოთხოვნების გაგზავნა, პასუხების დამუშავება და შეცდომების მართვა

async function reviewsRequest(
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

  const response = await fetch(`${REVIEWS_URL}${path}`, options);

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
            ? "Product or review not found."
            : `Reviews request failed (${response.status}).`;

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

// პროდუქტის ან შეფასების ID-ის სისწორის შემოწმება

function validateId(value, label) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`A valid ${label} ID is required.`);
  }

  return id;
}

// პროდუქტის შეფასების რიცხვითი მნიშვნელობის შემოწმება

function validateRate(value) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === ""
  ) {
    throw new Error("A numeric rating is required.");
  }

  const rate = Number(value);

  if (!Number.isFinite(rate)) {
    throw new Error("A numeric rating is required.");
  }

  return rate;
}

// პროდუქტის შეფასებების მიღება სერვერიდან

export async function getProductReviews(productId) {
  const id = validateId(productId, "product");

  return reviewsRequest(`/${id}`);
}

// პროდუქტის ახალი შეფასების დამატება

export async function createReview(productId, rate) {
  return reviewsRequest("", {
    method: "POST",
    requiresAuth: true,
    body: {
      productId: validateId(productId, "product"),
      rate: validateRate(rate),
    },
  });
}

// მომხმარებლის მიერ დამატებული პროდუქტის შეფასების შეცვლა

export async function updateReview(reviewId, rate) {
  return reviewsRequest("", {
    method: "PUT",
    requiresAuth: true,
    body: {
      reviewId: validateId(reviewId, "review"),
      rate: validateRate(rate),
    },
  });
}

// კონკრეტული პროდუქტის შეფასების წაშლა

export async function deleteReview(productId) {
  const id = validateId(productId, "product");

  return reviewsRequest(`/${id}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

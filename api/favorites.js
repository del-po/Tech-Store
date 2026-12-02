const favoritesUrl = "https://shopapi.stepacademy.ge/api/favorites";
const apiKey = "621bd916-caa0-46f9-b72c-daed068e1c90";

// სერვერიდან იღებს ფავორიტი პროდუქტების სიას

export const getFavorites = async (take = 20, page = 1) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to view your favorites.");
  }

  const params = new URLSearchParams({
    Take: String(take),
    Page: String(page),
  });

  const response = await fetch(`${favoritesUrl}?${params}`, {
    method: "GET",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load favorites: ${response.status}`);
  }

  const result = await response.json();

  if (!Array.isArray(result?.data?.items)) {
    throw new Error("Invalid favorites response.");
  }

  return result.data;
};

// ფავორიტებში დამატება

export const addToFavorites = async (productId) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to add products to your favorites.");
  }

  if (!Number.isInteger(productId) || productId < 1) {
    throw new Error("Product ID must be a positive whole number.");
  }

  const response = await fetch(`${favoritesUrl}/${productId}`, {
    method: "POST",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to add favorite: ${response.status}`);
  }

  return response;
};

// ფავორიტებიდან წაშლა

export const removeFromFavorites = async (productId) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to remove products from your favorites.");
  }

  if (!Number.isInteger(productId) || productId < 1) {
    throw new Error("Product ID must be a positive whole number.");
  }

  const response = await fetch(`${favoritesUrl}/${productId}`, {
    method: "DELETE",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to remove favorite: ${response.status}`);
  }

  return response;
};

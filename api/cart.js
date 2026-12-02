const cartUrl = "https://shopapi.stepacademy.ge/api/cart";
const apiKey = "621bd916-caa0-46f9-b72c-daed068e1c90";

// მიმდინარე კალათის პროდუქტების, რაოდენობებისა და ფასების მიღება

const currentCart = async (take = 20, page = 1) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to view your cart.");
  }

  if (
    !Number.isInteger(take) ||
    take < 1 ||
    !Number.isInteger(page) ||
    page < 1
  ) {
    throw new Error("Take and Page must be positive whole numbers.");
  }

  const response = await fetch(`${cartUrl}?Take=${take}&Page=${page}`, {
    method: "GET",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load cart: ${response.status}`);
  }

  const data = await response.json();
  return data;
};

// კალათაში დამატება

const addToCart = async (productId, quantity = 1) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to add products to your cart.");
  }

  if (!Number.isInteger(productId) || productId < 1) {
    throw new Error("Product ID must be a positive whole number.");
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Quantity must be a positive whole number.");
  }

  const response = await fetch(`${cartUrl}/add-to-cart`, {
    method: "POST",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ productId, quantity }),
  });

  if (!response.ok) {
    throw new Error(`Failed to add product: ${response.status}`);
  }

  return response;
};

// კალათიდან წაშლა

const removeFromCart = async (productId, cartItemId) => {
  const token = localStorage.getItem("accessToken");
  if (!token)
    throw new Error("Please sign in to remove products from your cart.");
  if (!Number.isSafeInteger(productId) || productId < 1) {
    throw new Error("Product ID must be a positive whole number.");
  }
  const sendDelete = (id) =>
    fetch(`${cartUrl}/remove-from-cart/${id}`, {
      method: "DELETE",
      headers: { "X-STEP-KEY": apiKey, Authorization: `Bearer ${token}` },
    });
  let response = await sendDelete(productId);

  if (response.status === 404) {
    const entries = [];
    let page = 1;
    let data;
    do {
      const result = await currentCart(20, page);
      data = result?.data;
      if (!Array.isArray(data?.items))
        throw new Error("Invalid cart response.");
      entries.push(...data.items);
      page++;
      if (data.hasMore && !data.items.length)
        throw new Error("Could not verify cart item.");
    } while (data.hasMore);
    const entry = entries.find(
      (item) =>
        Number(item.product?.id) === productId &&
        (cartItemId === undefined || Number(item.id) === cartItemId),
    );
    if (!entry) {
      return response;
    }
    const entryId = Number(entry.id);
    if (Number.isSafeInteger(entryId) && entryId > 0 && entryId !== productId) {
      response = await sendDelete(entryId);
    }
  }
  if (!response.ok) {
    const text = await response.text();
    let message = "";
    try {
      const data = JSON.parse(text);
      message = data?.detail || data?.message || data?.title || "";
    } catch {
      message = text;
    }
    throw new Error(message || `Failed to remove product: ${response.status}`);
  }
  return response;
};

// კალათაში პროდუქციის რაოდენობის ცვლილება

const editQuantity = async (itemId, quantity) => {
  const token = localStorage.getItem("accessToken");

  if (!token) {
    throw new Error("Please sign in to change quantities.");
  }

  if (!Number.isInteger(itemId) || itemId < 1) {
    throw new Error("Cart item ID must be a positive whole number.");
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Quantity must be a positive whole number.");
  }

  const response = await fetch(`${cartUrl}/edit-quantity`, {
    method: "PUT",
    headers: {
      "X-STEP-KEY": apiKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ itemId, quantity }),
  });

  if (!response.ok) {
    throw new Error(`Failed to change quantity: ${response.status}`);
  }

  return response;
};

export { currentCart, addToCart, removeFromCart, editQuantity };

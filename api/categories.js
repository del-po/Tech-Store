const categoriesUrl = "https://shopapi.stepacademy.ge/api/categories";
const apiKey = "621bd916-caa0-46f9-b72c-daed068e1c90";

// პროდუქტების კატეგორიების მიღება

export const getCategories = async () => {
  const response = await fetch(categoriesUrl, {
    method: "GET",
    headers: {
      "X-STEP-KEY": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to load categories: ${response.status}`);
  }

  const result = await response.json();
  return result.data;
};

import { createProductCard } from "../../products/product-card/product-card.js";
import { getHomeProducts } from "../featured-products/featured-products.js";

// New Arrivals სექციაში აჩვენებს ოთხ უახლეს პროდუქტს

export async function initNewArrivals() {
  const grid = document.querySelector(".new-arrivals__grid");

  if (!grid || grid.dataset.loading === "true") return;

  grid.dataset.loading = "true";
  grid.setAttribute("aria-busy", "true");
  grid.textContent = "Loading new arrivals...";

  try {
    const products = await getHomeProducts();

    // ასლის დალაგებით საერთო პროდუქტების სია უცვლელი რჩება.

    const newest = [...products]
      .sort((a, b) => {
        const dateA = Date.parse(a.createdAt) || 0;
        const dateB = Date.parse(b.createdAt) || 0;

        return dateB - dateA;
      })
      .slice(4, 8);

    grid.innerHTML = newest
      .map((product) =>
        createProductCard({
          ...product,
          isNew: true,
        }),
      )
      .join("");

    // მარაგის ამოწურვის შემთხვევაში ვთიშავთ კალათაში დამატებას.

    grid.querySelectorAll("[data-add-to-cart]").forEach((button) => {
      const product = newest.find(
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

    if (!newest.length) {
      grid.textContent = "No new arrivals available.";
    }
  } catch (error) {
    console.error("Could not load new arrivals:", error);

    const message = document.createElement("p");
    message.setAttribute("role", "status");
    message.textContent = "Could not load new arrivals.";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Retry";
    retry.addEventListener("click", initNewArrivals);

    grid.replaceChildren(message, retry);
  } finally {
    grid.dataset.loading = "false";
    grid.setAttribute("aria-busy", "false");
  }
}

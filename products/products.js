import { initHeader } from "../header/header.js";

const headerMount = document.querySelector("[data-header]");
const allProductsMount = document.querySelector("[data-all-products]");
const footerMount = document.querySelector("[data-footer]");

const productsGalleryMount = document.querySelector("[data-products-gallery]");

// --------------------------------
// HEADER
// --------------------------------

async function loadHeader() {
  if (!headerMount) return;

  try {
    const response = await fetch("../header/header.xml");

    if (!response.ok) {
      throw new Error(`Failed to load header: ${response.status}`);
    }

    const html = await response.text();

    headerMount.innerHTML = html;

    initHeader();
  } catch (error) {
    console.error(error);
  }
}

// --------------------------------
// ALL PRODUCTS
// --------------------------------

async function loadAllProducts() {
  if (!allProductsMount) return;

  try {
    const response = await fetch("./all-products/all-products.html");

    if (!response.ok) {
      throw new Error(`Failed to load All Products: ${response.status}`);
    }

    const html = await response.text();

    allProductsMount.innerHTML = html;
  } catch (error) {
    console.error(error);
  }
}

// --------------------------------
// PRODUCTS GALLERY
// --------------------------------

async function loadProductsGallery() {
  if (!productsGalleryMount) return;

  try {
    const response = await fetch("./products-gallery/products-gallery.xml");

    if (!response.ok) {
      throw new Error(`Failed to load Products Gallery: ${response.status}`);
    }

    const html = await response.text();

    productsGalleryMount.innerHTML = html;

    const { initProductsGallery } =
      await import("./products-gallery/products-gallery.js");

    initProductsGallery();
  } catch (error) {
    console.error(error);
  }
}

// --------------------------------
// FOOTER
// --------------------------------

async function loadFooter() {
  if (!footerMount) return;

  try {
    const response = await fetch("../footer/footer.html");

    if (!response.ok) {
      throw new Error(`Failed to load footer: ${response.status}`);
    }

    const html = await response.text();

    footerMount.innerHTML = html;
  } catch (error) {
    console.error(error);
  }
}

// --------------------------------
// LOAD
// --------------------------------

loadHeader();
loadAllProducts();
loadProductsGallery();
loadFooter();

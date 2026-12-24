const wrapper = require("../utils/wrapper");
const parsePagination = require("../utils/pagination");
const respondError = require("../utils/respondError");
const { deleteStoredImage, uploadImage } = require("../services/imageStorage");
const {
  getAllProduct,
  getCountProduct,
  newProduct,
  editProduct,
  getProductbyId,
  deleteProduct,
} = require("../repositories/product.repository");

function parsePrice(value) {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  const normalized = /^\d{1,3}(?:\.\d{3})+$/.test(raw)
    ? raw.replace(/\./g, "")
    : raw;
  if (!/^\d+$/.test(normalized)) return null;
  const price = Number(normalized);
  return Number.isSafeInteger(price) && price > 0 && price <= 2147483647
    ? price
    : null;
}

function validStock(value) {
  return (
    value !== undefined && Number.isInteger(Number(value)) && Number(value) >= 0
  );
}

module.exports = {
  getAllProduct: async (req, res) => {
    const pagination = parsePagination(req.query, 20);
    if (!pagination) {
      return wrapper.response(res, 400, "Invalid pagination values", null);
    }

    const sortOrder = req.query.sortOrder || "asc";
    if (!["asc", "desc"].includes(sortOrder)) {
      return wrapper.response(res, 400, "Invalid sortOrder", null);
    }

    const search = typeof req.query.search === "string" ? req.query.search : "";
    const category =
      typeof req.query.category === "string" ? req.query.category : "";

    try {
      const [totalData, result] = await Promise.all([
        getCountProduct(search, category),
        getAllProduct(
          pagination.offset,
          pagination.limit,
          req.query.sortField || "id",
          sortOrder,
          search,
          category
        ),
      ]);

      return wrapper.response(
        res,
        200,
        result.data.length ? "Success Get Data" : "Data Not Found",
        result.data,
        {
          page: pagination.page,
          totalPage: Math.ceil(totalData / pagination.limit),
          limit: pagination.limit,
          totalData,
        }
      );
    } catch (error) {
      return respondError(res, error);
    }
  },

  createProduct: async (req, res) => {
    if (!req.file) {
      return wrapper.response(res, 422, "Image must be provided", null);
    }

    const body = req.body || {};
    const product_name = body.product_name ?? body.productName;
    const { price, stock, size, category, description } = body;
    if (typeof product_name !== "string" || !product_name.trim()) {
      return wrapper.response(res, 400, "Product name is required", null);
    }
    const parsedPrice = parsePrice(price);
    if (parsedPrice === null) {
      return wrapper.response(
        res,
        400,
        "Price must be a positive number",
        null
      );
    }
    if (stock !== undefined && !validStock(stock)) {
      return wrapper.response(
        res,
        400,
        "Stock must be a non-negative integer",
        null
      );
    }

    let storedImage;
    try {
      storedImage = await uploadImage(req.file);
      const result = await newProduct({
        product_name: product_name.trim(),
        price: parsedPrice,
        stock,
        size,
        category,
        image: storedImage,
        description,
      });
      return wrapper.response(
        res,
        result.status,
        "Product created",
        result.data[0]
      );
    } catch (error) {
      if (storedImage) {
        try {
          await deleteStoredImage(storedImage);
        } catch (cleanupError) {
          console.error(
            "Could not remove unreferenced product image:",
            cleanupError
          );
        }
      }
      return respondError(res, error);
    }
  },

  editProduct: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid product ID", null);
    }

    const body = req.body || {};
    const product_name = body.product_name ?? body.productName;
    const { price, stock, size, category, description } = body;
    if (
      product_name !== undefined &&
      (typeof product_name !== "string" || !product_name.trim())
    ) {
      return wrapper.response(res, 400, "Invalid product name", null);
    }
    const parsedPrice = price === undefined ? undefined : parsePrice(price);
    if (price !== undefined && parsedPrice === null) {
      return wrapper.response(
        res,
        400,
        "Price must be a positive number",
        null
      );
    }
    if (stock !== undefined && !validStock(stock)) {
      return wrapper.response(
        res,
        400,
        "Stock must be a non-negative integer",
        null
      );
    }
    if (
      product_name === undefined &&
      price === undefined &&
      stock === undefined &&
      size === undefined &&
      category === undefined &&
      description === undefined &&
      !req.file
    ) {
      return wrapper.response(res, 400, "No product fields supplied", null);
    }

    let newImage;
    try {
      const existing = await getProductbyId(id);
      if (!existing.data.length) {
        return wrapper.response(res, 404, "Product not found", null);
      }

      if (req.file) newImage = await uploadImage(req.file);
      const result = await editProduct(id, {
        product_name: product_name?.trim(),
        price: parsedPrice,
        stock,
        size,
        category,
        description,
        image: newImage,
      });

      if (newImage) {
        const oldImage = existing.data[0].image;
        newImage = undefined;
        try {
          await deleteStoredImage(oldImage);
        } catch (cleanupError) {
          console.error(
            "Could not remove previous product image:",
            cleanupError
          );
        }
      }

      return wrapper.response(
        res,
        result.status,
        "Product updated",
        result.data[0]
      );
    } catch (error) {
      if (newImage) {
        try {
          await deleteStoredImage(newImage);
        } catch (cleanupError) {
          console.error(
            "Could not remove uploaded product image:",
            cleanupError
          );
        }
      }
      return respondError(res, error);
    }
  },

  getProductbyId: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid product ID", null);
    }
    try {
      const result = await getProductbyId(id);
      if (!result.data.length) {
        return wrapper.response(res, 404, "Product not found", null);
      }
      return wrapper.response(res, 200, "Success Get Product", result.data[0]);
    } catch (error) {
      return respondError(res, error);
    }
  },

  deleteProduct: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return wrapper.response(res, 400, "Invalid product ID", null);
    }
    try {
      const existing = await getProductbyId(id);
      if (!existing.data.length) {
        return wrapper.response(res, 404, "Product not found", null);
      }

      await deleteProduct(id);
      try {
        await deleteStoredImage(existing.data[0].image);
      } catch (cleanupError) {
        console.error("Could not remove product image:", cleanupError);
      }
      return wrapper.response(res, 200, "Product deleted", null);
    } catch (error) {
      return respondError(res, error);
    }
  },
};

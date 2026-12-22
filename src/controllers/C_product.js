const fs = require("fs/promises");
const path = require("path");
const wrapper = require("../helpers/wrapper");
const parsePagination = require("../helpers/pagination");
const respondError = require("../helpers/respondError");
const {
  getAllProduct,
  getCountProduct,
  newProduct,
  editProduct,
  getProductbyId,
  deleteProduct,
} = require("../repo/R_product");

const imageDirectory = path.resolve(__dirname, "..", "..", "images");

function imageUrl(file) {
  return `/images/${file.filename}`;
}

async function removeLocalImage(image) {
  if (typeof image !== "string" || !image.startsWith("/images/")) {
    return;
  }

  try {
    await fs.unlink(path.join(imageDirectory, path.basename(image)));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Could not remove image file:", error);
    }
  }
}

function validPrice(value) {
  return (
    value !== undefined && Number.isFinite(Number(value)) && Number(value) > 0
  );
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

    const { product_name, price, stock, size, category, description } =
      req.body || {};
    if (typeof product_name !== "string" || !product_name.trim()) {
      await removeLocalImage(imageUrl(req.file));
      return wrapper.response(res, 400, "Product name is required", null);
    }
    if (!validPrice(price)) {
      await removeLocalImage(imageUrl(req.file));
      return wrapper.response(
        res,
        400,
        "Price must be a positive number",
        null
      );
    }
    if (stock !== undefined && !validStock(stock)) {
      await removeLocalImage(imageUrl(req.file));
      return wrapper.response(
        res,
        400,
        "Stock must be a non-negative integer",
        null
      );
    }

    try {
      const result = await newProduct({
        product_name: product_name.trim(),
        price,
        stock,
        size,
        category,
        image: imageUrl(req.file),
        description,
      });
      return wrapper.response(
        res,
        result.status,
        "Product created",
        result.data[0]
      );
    } catch (error) {
      await removeLocalImage(imageUrl(req.file));
      return respondError(res, error);
    }
  },

  editProduct: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      if (req.file) await removeLocalImage(imageUrl(req.file));
      return wrapper.response(res, 400, "Invalid product ID", null);
    }

    const { product_name, price, stock, size, category, description } =
      req.body || {};
    if (
      product_name !== undefined &&
      (typeof product_name !== "string" || !product_name.trim())
    ) {
      if (req.file) await removeLocalImage(imageUrl(req.file));
      return wrapper.response(res, 400, "Invalid product name", null);
    }
    if (price !== undefined && !validPrice(price)) {
      if (req.file) await removeLocalImage(imageUrl(req.file));
      return wrapper.response(
        res,
        400,
        "Price must be a positive number",
        null
      );
    }
    if (stock !== undefined && !validStock(stock)) {
      if (req.file) await removeLocalImage(imageUrl(req.file));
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

    try {
      const existing = await getProductbyId(id);
      if (!existing.data.length) {
        if (req.file) await removeLocalImage(imageUrl(req.file));
        return wrapper.response(res, 404, "Product not found", null);
      }

      const result = await editProduct(id, {
        product_name: product_name?.trim(),
        price,
        stock,
        size,
        category,
        description,
        image: req.file ? imageUrl(req.file) : undefined,
      });

      if (req.file) {
        try {
          await removeLocalImage(existing.data[0].image);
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
      if (req.file) {
        try {
          await removeLocalImage(imageUrl(req.file));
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
        await removeLocalImage(existing.data[0].image);
      } catch (cleanupError) {
        console.error("Could not remove product image:", cleanupError);
      }
      return wrapper.response(res, 200, "Product deleted", null);
    } catch (error) {
      return respondError(res, error);
    }
  },
};

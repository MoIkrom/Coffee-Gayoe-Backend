const wrapper = require("../utils/wrapper");
const respondError = require("../utils/respondError");
const promoRepo = require("../repositories/promo.repository");

function validDate(value) {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    !Number.isNaN(new Date(value).getTime())
  );
}

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

module.exports = {
  getAll: async (req, res) => {
    try {
      const data = await promoRepo.getAll();
      return wrapper.response(res, 200, "Promos retrieved", data);
    } catch (error) {
      return respondError(res, error);
    }
  },

  getById: async (req, res) => {
    const id = validId(req.params.id);
    if (!id) {
      return wrapper.response(res, 400, "Invalid promo ID", null);
    }
    try {
      const promo = await promoRepo.getById(id);
      if (!promo) {
        return wrapper.response(res, 404, "Promo not found", null);
      }
      return wrapper.response(res, 200, "Promo retrieved", promo);
    } catch (error) {
      return respondError(res, error);
    }
  },

  create: async (req, res) => {
    const {
      promo_name,
      code,
      valid,
      discount,
      description,
      price,
      image,
      product_id,
    } = req.body || {};
    if (
      typeof code !== "string" ||
      !code.trim() ||
      !Number.isSafeInteger(Number(discount)) ||
      Number(discount) < 0 ||
      !validDate(valid)
    ) {
      return wrapper.response(
        res,
        400,
        "Valid code, non-negative integer discount, and date are required",
        null
      );
    }
    if (
      price !== undefined &&
      price !== null &&
      (!Number.isSafeInteger(Number(price)) || Number(price) < 0)
    ) {
      return wrapper.response(res, 400, "Invalid promo price", null);
    }
    if (
      product_id !== undefined &&
      product_id !== null &&
      !validId(product_id)
    ) {
      return wrapper.response(res, 400, "Invalid product_id", null);
    }
    try {
      const promo = await promoRepo.create({
        promo_name,
        code: code.trim().toUpperCase(),
        valid,
        discount,
        description,
        price,
        image,
        product_id,
      });
      return wrapper.response(res, 201, "Promo created", promo);
    } catch (error) {
      return respondError(res, error);
    }
  },

  update: async (req, res) => {
    const id = validId(req.params.id);
    if (!id) {
      return wrapper.response(res, 400, "Invalid promo ID", null);
    }
    const data = { ...(req.body || {}) };
    if (data.code !== undefined) {
      if (typeof data.code !== "string" || !data.code.trim()) {
        return wrapper.response(res, 400, "Invalid promo code", null);
      }
      data.code = data.code.trim().toUpperCase();
    }
    if (
      data.discount !== undefined &&
      (!Number.isSafeInteger(Number(data.discount)) ||
        Number(data.discount) < 0)
    ) {
      return wrapper.response(res, 400, "Invalid discount", null);
    }
    if (data.valid !== undefined && !validDate(data.valid)) {
      return wrapper.response(res, 400, "Invalid valid date", null);
    }
    if (
      data.product_id !== undefined &&
      data.product_id !== null &&
      !validId(data.product_id)
    ) {
      return wrapper.response(res, 400, "Invalid product_id", null);
    }
    if (
      data.price !== undefined &&
      data.price !== null &&
      (!Number.isSafeInteger(Number(data.price)) || Number(data.price) < 0)
    ) {
      return wrapper.response(res, 400, "Invalid promo price", null);
    }
    if (
      !Object.keys(data).some((key) =>
        [
          "promo_name",
          "code",
          "valid",
          "discount",
          "description",
          "price",
          "image",
          "product_id",
        ].includes(key)
      )
    ) {
      return wrapper.response(res, 400, "No promo fields supplied", null);
    }
    try {
      const promo = await promoRepo.update(id, data);
      return wrapper.response(res, 200, "Promo updated", promo);
    } catch (error) {
      return respondError(res, error);
    }
  },

  delete: async (req, res) => {
    const id = validId(req.params.id);
    if (!id) {
      return wrapper.response(res, 400, "Invalid promo ID", null);
    }
    try {
      await promoRepo.delete(id);
      return wrapper.response(res, 200, "Promo deleted", null);
    } catch (error) {
      return respondError(res, error);
    }
  },
};

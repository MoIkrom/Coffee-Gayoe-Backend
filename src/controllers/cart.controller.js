const wrapper = require("../utils/wrapper");
const respondError = require("../utils/respondError");
const { addCart } = require("../repositories/cart.repository");
const maxInteger = 2147483647;

module.exports = {
  addCart: async (req, res) => {
    const { product_id, size, qty, delivery } = req.body || {};
    if (
      !Number.isSafeInteger(Number(product_id)) ||
      Number(product_id) < 1 ||
      Number(product_id) > maxInteger ||
      !Number.isSafeInteger(Number(qty)) ||
      Number(qty) < 1 ||
      Number(qty) > maxInteger
    ) {
      return wrapper.response(
        res,
        400,
        "Valid product_id and positive qty are required",
        null
      );
    }

    try {
      const result = await addCart({
        user_id: req.userPayload.user_id,
        product_id,
        size,
        qty,
        delivery,
      });
      return wrapper.response(
        res,
        result.status,
        "Cart item added",
        result.data[0]
      );
    } catch (error) {
      return respondError(res, error);
    }
  },
};

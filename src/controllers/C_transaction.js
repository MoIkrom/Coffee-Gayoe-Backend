const wrapper = require("../helpers/wrapper");
const parsePagination = require("../helpers/pagination");
const respondError = require("../helpers/respondError");
const {
  getAllTransactions,
  getCountTransactions,
  getTransactionDetails,
  createTransactions,
  getCountHistory,
  getHistory,
} = require("../repo/R_transaction");

const maxInteger = 2147483647;

module.exports = {
  getTransaction: async (req, res) => {
    const pagination = parsePagination(req.query, 20);
    if (!pagination) {
      return wrapper.response(res, 400, "Invalid pagination values", null);
    }
    try {
      const [totalData, result] = await Promise.all([
        getCountTransactions(),
        getAllTransactions(pagination.offset, pagination.limit),
      ]);
      return wrapper.response(
        res,
        result.status,
        "Success Get Transactions",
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

  createTransaction: async (req, res) => {
    const { items } = req.body || {};
    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.some(
        (item) =>
          !item ||
          typeof item !== "object" ||
          !Number.isSafeInteger(Number(item.product_id)) ||
          Number(item.product_id) < 1 ||
          Number(item.product_id) > maxInteger ||
          !Number.isSafeInteger(Number(item.quantity)) ||
          Number(item.quantity) < 1 ||
          Number(item.quantity) > maxInteger
      )
    ) {
      return wrapper.response(
        res,
        400,
        "Items must include valid product_id and positive quantity values",
        null
      );
    }

    try {
      const result = await createTransactions(req.userPayload.user_id, items);
      const transactionDetails = await getTransactionDetails(
        result.transaction.id
      );
      return wrapper.response(
        res,
        201,
        "Transaction created",
        transactionDetails
      );
    } catch (error) {
      return respondError(res, error);
    }
  },

  getHistory: async (req, res) => {
    const requestedUserId = Number(req.params.id);
    if (!Number.isSafeInteger(requestedUserId) || requestedUserId < 1) {
      return wrapper.response(res, 400, "Invalid user ID", null);
    }
    if (
      req.userPayload.role !== "admin" &&
      requestedUserId !== req.userPayload.user_id
    ) {
      return wrapper.response(res, 403, "Forbidden", null);
    }

    const pagination = parsePagination(req.query, 20);
    if (!pagination) {
      return wrapper.response(res, 400, "Invalid pagination values", null);
    }
    try {
      const [totalData, result] = await Promise.all([
        getCountHistory(requestedUserId),
        getHistory(requestedUserId, pagination.offset, pagination.limit),
      ]);
      return wrapper.response(
        res,
        result.status,
        "Success Get Transaction History",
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
};

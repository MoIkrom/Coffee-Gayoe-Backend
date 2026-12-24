const wrapper = require("../utils/wrapper");
const parsePagination = require("../utils/pagination");
const respondError = require("../utils/respondError");
const {
  getAllTransactions,
  getCountTransactions,
  getTransactionDetails,
  getTransactionByOrderId,
  getTransactionByMidtransOrderId,
  createTransactions,
  getCountHistory,
  getHistory,
  updateTransactionStatus,
  getDashboardReport: loadDashboardReport,
} = require("../repositories/transaction.repository");
const {
  createSnapTransaction,
  getTransactionStatus,
  mapPaymentStatus,
  verifyNotificationSignature,
} = require("../services/midtrans");

const maxInteger = 2147483647;
const paidStatuses = new Set(["paid", "settlement", "capture"]);
const terminalStatuses = new Set(["failed", "expired", "refunded"]);
const transactionSortFields = new Set([
  "createdAt",
  "totalBelanja",
  "orderId",
  "status",
]);

function isValidTimezone(timezone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch (error) {
    return false;
  }
}

async function syncPaymentStatus(transaction, providerStatus, expectedOrderId) {
  if (
    providerStatus.order_id !== expectedOrderId ||
    transaction.midtransOrderId !== expectedOrderId ||
    Number(providerStatus.gross_amount) !== transaction.totalBelanja
  ) {
    const error = new Error("Payment details do not match this order");
    error.status = 400;
    throw error;
  }

  const status = mapPaymentStatus(
    providerStatus.transaction_status,
    providerStatus.fraud_status
  );
  if (!status) return transaction.status;
  if (terminalStatuses.has(transaction.status)) return transaction.status;
  if (
    paidStatuses.has(transaction.status) &&
    !paidStatuses.has(status) &&
    status !== "refunded"
  ) {
    return transaction.status;
  }
  if (status !== transaction.status) {
    await updateTransactionStatus(transaction.id, status);
  }
  return status;
}

module.exports = {
  getTransaction: async (req, res) => {
    const pagination = parsePagination(req.query, 20);
    if (!pagination) {
      return wrapper.response(res, 400, "Invalid pagination values", null);
    }
    const search = req.query.search === undefined ? "" : req.query.search;
    const sortBy =
      req.query.sortBy === undefined ? "createdAt" : req.query.sortBy;
    const sortOrder =
      req.query.sortOrder === undefined ? "desc" : req.query.sortOrder;
    if (
      typeof search !== "string" ||
      search.length > 100 ||
      typeof sortBy !== "string" ||
      !transactionSortFields.has(sortBy) ||
      typeof sortOrder !== "string" ||
      !["asc", "desc"].includes(sortOrder)
    ) {
      return wrapper.response(res, 400, "Invalid transaction filters", null);
    }

    const filters = { search: search.trim(), sortBy, sortOrder };
    try {
      const [totalData, result] = await Promise.all([
        getCountTransactions(filters),
        getAllTransactions(pagination.offset, pagination.limit, filters),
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

  getDashboardReport: async (req, res) => {
    const from = new Date(req.query.from);
    const to = new Date(req.query.to);
    const bucket = req.query.bucket;
    const timezone = req.query.timezone;
    if (
      typeof req.query.from !== "string" ||
      typeof req.query.to !== "string" ||
      Number.isNaN(from.getTime()) ||
      Number.isNaN(to.getTime()) ||
      from >= to ||
      to - from > 366 * 24 * 60 * 60 * 1000 ||
      !["hour", "day", "month"].includes(bucket) ||
      typeof timezone !== "string" ||
      timezone.length > 64 ||
      !isValidTimezone(timezone)
    ) {
      return wrapper.response(res, 400, "Invalid report filters", null);
    }

    try {
      const report = await loadDashboardReport({
        from,
        to,
        bucket,
        timezone,
      });
      return wrapper.response(res, 200, "Sales report retrieved", report);
    } catch (error) {
      return respondError(res, error);
    }
  },

  createTransaction: async (req, res) => {
    const { items, orderType, deliveryAddress, tableNumber } = req.body || {};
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
    if (
      !["dine_in", "takeaway", "online"].includes(orderType) ||
      (orderType === "dine_in" &&
        (typeof tableNumber !== "string" ||
          !tableNumber.trim() ||
          tableNumber.trim().length > 32)) ||
      (orderType === "online" &&
        (typeof deliveryAddress !== "string" ||
          !deliveryAddress.trim() ||
          deliveryAddress.trim().length > 500))
    ) {
      return wrapper.response(
        res,
        400,
        "Invalid order fulfillment details",
        null
      );
    }

    try {
      const result = await createTransactions(req.userPayload.user_id, items, {
        orderType,
        deliveryAddress: orderType === "online" ? deliveryAddress.trim() : null,
        tableNumber: orderType === "dine_in" ? tableNumber.trim() : null,
      });
      const transactionDetails = await getTransactionDetails(
        result.transaction.id
      );
      let snapTransaction;
      try {
        snapTransaction = await createSnapTransaction({
          orderId: transactionDetails.midtransOrderId,
          amount: transactionDetails.totalBelanja,
          items: transactionDetails.items,
          customer: transactionDetails.user,
        });
      } catch (error) {
        await updateTransactionStatus(transactionDetails.id, "failed");
        throw error;
      }

      return wrapper.response(res, 201, "Transaction created", {
        ...transactionDetails,
        payment_url: snapTransaction.redirect_url,
      });
    } catch (error) {
      return respondError(res, error);
    }
  },

  midtransNotification: async (req, res) => {
    const notification = req.body;
    if (
      !notification ||
      typeof notification.order_id !== "string" ||
      typeof notification.status_code !== "string" ||
      typeof notification.gross_amount !== "string" ||
      typeof notification.signature_key !== "string" ||
      typeof notification.transaction_status !== "string"
    ) {
      return wrapper.response(res, 400, "Invalid payment notification", null);
    }
    const serverKey = process.env.SERVER_KEY_MIDTRANS;
    if (!serverKey) {
      return wrapper.response(
        res,
        503,
        "Midtrans server key is not configured",
        null
      );
    }
    if (!verifyNotificationSignature(notification, serverKey)) {
      return wrapper.response(res, 401, "Invalid payment signature", null);
    }

    try {
      const transaction = await getTransactionByMidtransOrderId(
        notification.order_id
      );
      if (!transaction) {
        return wrapper.response(res, 404, "Order not found", null);
      }
      const status = await syncPaymentStatus(
        transaction,
        notification,
        notification.order_id
      );
      return wrapper.response(res, 200, "Payment notification processed", {
        order_id: notification.order_id,
        status,
      });
    } catch (error) {
      return respondError(res, error);
    }
  },

  getPaymentStatus: async (req, res) => {
    try {
      const transactionId = Number(req.params.id);
      const isNumericId =
        Number.isSafeInteger(transactionId) && transactionId > 0;
      const transaction = isNumericId
        ? await getTransactionDetails(transactionId)
        : await getTransactionByOrderId(req.params.id);
      if (!transaction) {
        return wrapper.response(res, 404, "Order not found", null);
      }
      if (
        req.userPayload.role !== "admin" &&
        req.userPayload.user_id !== transaction.userId
      ) {
        return wrapper.response(res, 403, "Forbidden", null);
      }

      let status = transaction.status;
      if (status === "pending") {
        const providerStatus = await getTransactionStatus(
          transaction.midtransOrderId
        );
        status = await syncPaymentStatus(
          transaction,
          providerStatus,
          transaction.midtransOrderId
        );
      }
      return wrapper.response(res, 200, "Payment status retrieved", {
        id: transaction.id,
        orderId: transaction.orderId,
        status,
      });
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

const wrapper = require("../utils/wrapper");
const parsePagination = require("../utils/pagination");
const respondError = require("../utils/respondError");
const {
  getAllTransactions,
  getCountTransactions,
  getTransactionDetails,
  createTransactions,
  getCountHistory,
  getHistory,
  updateTransactionStatus,
  getDashboardReport: loadDashboardReport,
} = require("../repositories/transaction.repository");
const {
  createSnapTransaction,
  getTransactionIdFromOrderId,
  getTransactionStatus,
  mapPaymentStatus,
  verifyNotificationSignature,
} = require("../services/midtrans");

const maxInteger = 2147483647;
const paidStatuses = new Set(["paid", "settlement", "capture"]);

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
    getTransactionIdFromOrderId(expectedOrderId) !== transaction.id ||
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
  if (paidStatuses.has(transaction.status) && status === "pending") {
    return transaction.status;
  }
  if (transaction.status === "refunded" && status !== "refunded") {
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
      let snapTransaction;
      try {
        snapTransaction = await createSnapTransaction({
          orderId: String(transactionDetails.id),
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
      typeof notification.signature_key !== "string"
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

    const transactionId = getTransactionIdFromOrderId(notification.order_id);
    if (!transactionId) {
      return wrapper.response(res, 400, "Invalid order ID", null);
    }

    try {
      const transaction = await getTransactionDetails(transactionId);
      if (!transaction) {
        return wrapper.response(res, 404, "Order not found", null);
      }
      const providerStatus = await getTransactionStatus(notification.order_id);
      const status = await syncPaymentStatus(
        transaction,
        providerStatus,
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
    const transactionId = Number(req.params.id);
    if (!Number.isSafeInteger(transactionId) || transactionId < 1) {
      return wrapper.response(res, 400, "Invalid transaction ID", null);
    }

    try {
      const transaction = await getTransactionDetails(transactionId);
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
          String(transaction.id)
        );
        status = await syncPaymentStatus(
          transaction,
          providerStatus,
          String(transaction.id)
        );
      }
      return wrapper.response(res, 200, "Payment status retrieved", {
        id: transaction.id,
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

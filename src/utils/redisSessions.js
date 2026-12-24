const redis = require("../config/redis");

const sessionKey = (sessionId) => `auth:session:${sessionId}`;
const userSessionsKey = (userId) => `auth:user:${userId}:sessions`;
let connectionPromise;

async function ensureConnected() {
  if (redis.isReady) {
    return;
  }
  if (!process.env.REDIS_URL) {
    throw new Error("REDIS_URL must be configured before using sessions");
  }
  if (!connectionPromise) {
    if (redis.isOpen) {
      throw new Error("Redis connection is open but not ready");
    }
    connectionPromise = redis.connect().finally(() => {
      connectionPromise = null;
    });
  }
  await connectionPromise;
}

async function storeSession(sessionId, userId, ttlSeconds) {
  await ensureConnected();
  const userKey = userSessionsKey(userId);
  await redis
    .multi()
    .set(sessionKey(sessionId), String(userId), { EX: ttlSeconds })
    .sAdd(userKey, sessionId)
    .expire(userKey, ttlSeconds)
    .exec();
}

async function isSessionValid(sessionId, userId) {
  if (typeof sessionId !== "string" || !sessionId) {
    return false;
  }
  await ensureConnected();
  return (await redis.get(sessionKey(sessionId))) === String(userId);
}

async function revokeSession(sessionId, userId) {
  await ensureConnected();
  const userKey = userSessionsKey(userId);
  await redis
    .multi()
    .del(sessionKey(sessionId))
    .sRem(userKey, sessionId)
    .exec();
}

async function rotateSession(oldSessionId, newSessionId, userId, ttlSeconds) {
  await ensureConnected();
  const userKey = userSessionsKey(userId);
  await redis
    .multi()
    .set(sessionKey(newSessionId), String(userId), { EX: ttlSeconds })
    .sAdd(userKey, newSessionId)
    .del(sessionKey(oldSessionId))
    .sRem(userKey, oldSessionId)
    .expire(userKey, ttlSeconds)
    .exec();
}

async function revokeUserSessions(userId) {
  await ensureConnected();
  const userKey = userSessionsKey(userId);
  const sessionIds = await redis.sMembers(userKey);
  const transaction = redis.multi();

  sessionIds.forEach((sessionId) => transaction.del(sessionKey(sessionId)));
  transaction.del(userKey);
  await transaction.exec();
}

module.exports = {
  storeSession,
  isSessionValid,
  revokeSession,
  rotateSession,
  revokeUserSessions,
};

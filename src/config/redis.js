const { createClient } = require("redis");

const redisUrl = process.env.REDIS_URL;

const client = createClient({
  url: redisUrl || "redis://localhost:6379",
  username: process.env.REDIS_USER || undefined,
  password: process.env.REDIS_PWD || undefined,
  socket: {
    reconnectStrategy: (retries) =>
      retries < 5
        ? Math.min(retries * 200, 1000)
        : new Error("Redis connection failed"),
  },
});

client.on("error", (error) => {
  console.error("Redis client error:", error.message);
});

client.on("ready", () => {
  console.log("Redis connection ready");
});

module.exports = client;

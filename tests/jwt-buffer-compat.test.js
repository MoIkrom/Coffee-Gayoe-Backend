const assert = require("assert");
const Module = require("module");

const originalLoad = Module._load;
Module._load = function loadWithoutSlowBuffer(request, parent, isMain) {
  const loaded = originalLoad.call(this, request, parent, isMain);
  if (request === "buffer") {
    return { ...loaded, SlowBuffer: undefined };
  }
  return loaded;
};

try {
  const jwt = require("jsonwebtoken");
  const token = jwt.sign({ user_id: 1 }, "test-secret");
  assert.deepStrictEqual(jwt.verify(token, "test-secret").user_id, 1);
  console.log("JWT signing and verification work without SlowBuffer.");
} finally {
  Module._load = originalLoad;
}

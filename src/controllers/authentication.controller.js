const bcrypt = require("bcrypt");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { getUserByEmail } = require("../repositories/users.repository");
const {
  logout,
  createToken,
  rotateSession,
  isSessionValid,
  createPasswordResetToken,
  deletePasswordResetToken,
  hasRecentPasswordResetToken,
  isPasswordResetTokenValid,
  resetPassword: updatePasswordWithResetToken,
} = require("../repositories/authentication.repository");
const { sendPasswordResetEmail } = require("../utils/mail");
const wrapper = require("../utils/wrapper");
const respondError = require("../utils/respondError");

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createAccessToken(payload) {
  return jwt.sign(payload, process.env.SECRET_KEY, {
    expiresIn: "1d",
    issuer: process.env.ISSUER,
  });
}

function createRefreshToken(payload) {
  return jwt.sign(payload, process.env.SECRET_KEY_REFRESH, {
    expiresIn: "3d",
    issuer: process.env.ISSUER,
  });
}

module.exports = {
  requestPasswordReset: async (req, res) => {
    const { email } = req.body || {};
    if (typeof email !== "string" || !emailPattern.test(email.trim())) {
      return wrapper.response(res, 400, "Email is not valid", null);
    }

    try {
      const account = await getUserByEmail(email.trim().toLowerCase());
      if (account.data.length) {
        const user = account.data[0];
        const withinCooldown = await hasRecentPasswordResetToken(
          user.id,
          new Date(Date.now() - 60 * 1000)
        );
        if (!withinCooldown) {
          const rawToken = crypto.randomBytes(32).toString("hex");
          const tokenHash = crypto
            .createHash("sha256")
            .update(rawToken)
            .digest("hex");
          const resetToken = await createPasswordResetToken(
            user.id,
            tokenHash,
            new Date(Date.now() + 60 * 60 * 1000)
          );

          try {
            if (!process.env.FRONTEND_URL) {
              throw new Error("FRONTEND_URL is not configured");
            }
            const resetUrl = new URL(
              "/reset-password",
              process.env.FRONTEND_URL
            );
            resetUrl.searchParams.set("token", rawToken);
            await sendPasswordResetEmail({
              to: user.email,
              name: user.username,
              resetUrl: resetUrl.toString(),
            });
          } catch (error) {
            await deletePasswordResetToken(resetToken.id);
            throw error;
          }
        }
      }

      return wrapper.response(
        res,
        200,
        "If an account exists for that email, password reset instructions will be sent.",
        null
      );
    } catch (error) {
      console.error("Password reset request failed:", error.message);
      return wrapper.response(
        res,
        500,
        "Unable to process the password reset request",
        null
      );
    }
  },

  resetPassword: async (req, res) => {
    const { token, newPassword, confirmPassword } = req.body || {};
    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token) ||
      typeof newPassword !== "string" ||
      typeof confirmPassword !== "string"
    ) {
      return wrapper.response(
        res,
        400,
        "A valid token, newPassword, and confirmPassword are required",
        null
      );
    }
    if (newPassword.length < 8) {
      return wrapper.response(
        res,
        400,
        "Password must be at least 8 characters",
        null
      );
    }
    if (newPassword !== confirmPassword) {
      return wrapper.response(res, 400, "Password does not match", null);
    }

    try {
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      if (!(await isPasswordResetTokenValid(tokenHash))) {
        return wrapper.response(
          res,
          400,
          "Reset token is invalid or expired",
          null
        );
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      const updated = await updatePasswordWithResetToken(
        tokenHash,
        passwordHash
      );
      if (!updated) {
        return wrapper.response(
          res,
          400,
          "Reset token is invalid or expired",
          null
        );
      }

      return wrapper.response(res, 200, "Password reset successful", null);
    } catch (error) {
      return respondError(res, error);
    }
  },

  login: async (req, res) => {
    const { email, password } = req.body || {};
    if (
      typeof email !== "string" ||
      !emailPattern.test(email.trim()) ||
      typeof password !== "string" ||
      !password
    ) {
      return wrapper.response(
        res,
        400,
        "Valid email and password are required",
        null
      );
    }

    try {
      const result = await getUserByEmail(email.trim().toLowerCase());
      const user = result.data[0];
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return wrapper.response(res, 401, "Invalid email or password", null);
      }

      const payload = {
        user_id: user.id,
        role: user.role,
        session_id: crypto.randomBytes(16).toString("hex"),
      };
      const token = createAccessToken(payload);
      const refreshToken = createRefreshToken(payload);
      await createToken(payload.session_id, payload.user_id);

      return wrapper.response(res, 200, "Login Success", {
        payload,
        token,
        refreshToken,
      });
    } catch (error) {
      return respondError(res, error);
    }
  },

  logout: async (req, res) => {
    try {
      await logout(req.userPayload.session_id, req.userPayload.user_id);
      return wrapper.response(res, 200, "Logout Success", null);
    } catch (error) {
      return respondError(res, error);
    }
  },

  refresh: async (req, res) => {
    const { refreshToken } = req.body || {};
    if (typeof refreshToken !== "string" || !refreshToken) {
      return wrapper.response(res, 400, "refreshToken is required", null);
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.SECRET_KEY_REFRESH, {
        issuer: process.env.ISSUER,
      });
    } catch (error) {
      return wrapper.response(
        res,
        401,
        "Invalid or expired refresh token",
        null
      );
    }

    if (
      !payload.session_id ||
      !Number.isSafeInteger(payload.user_id) ||
      !(await isSessionValid(payload.session_id, payload.user_id))
    ) {
      return wrapper.response(res, 401, "Session is no longer valid", null);
    }

    try {
      const newSessionId = crypto.randomBytes(16).toString("hex");
      const nextPayload = {
        user_id: payload.user_id,
        role: payload.role,
        session_id: newSessionId,
      };
      await rotateSession(payload.session_id, newSessionId, payload.user_id);

      return wrapper.response(res, 200, "Token refreshed", {
        payload: nextPayload,
        token: createAccessToken(nextPayload),
        refreshToken: createRefreshToken(nextPayload),
      });
    } catch (error) {
      return respondError(res, error);
    }
  },
};

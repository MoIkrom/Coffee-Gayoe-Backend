const prisma = require("../config/prisma");
const {
  storeSession,
  revokeSession,
  rotateSession,
  revokeUserSessions,
  isSessionValid,
} = require("../helpers/redisSessions");

module.exports = {
  logout: (sessionId, userId) => revokeSession(sessionId, userId),
  createToken: (sessionId, userId) =>
    storeSession(sessionId, userId, 3 * 24 * 60 * 60),
  rotateSession: (oldSessionId, newSessionId, userId) =>
    rotateSession(oldSessionId, newSessionId, userId, 3 * 24 * 60 * 60),
  isSessionValid,
  createPasswordResetToken: async (userId, tokenHash, expiresAt) => {
    await prisma.passwordResetToken.deleteMany({
      where: { userId: Number(userId), usedAt: null },
    });
    return prisma.passwordResetToken.create({
      data: { userId: Number(userId), tokenHash, expiresAt },
    });
  },
  hasRecentPasswordResetToken: async (userId, since) =>
    Boolean(
      await prisma.passwordResetToken.findFirst({
        where: {
          userId: Number(userId),
          usedAt: null,
          createdAt: { gt: since },
        },
        select: { id: true },
      })
    ),
  isPasswordResetTokenValid: async (tokenHash) =>
    Boolean(
      await prisma.passwordResetToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true },
      })
    ),
  deletePasswordResetToken: (id) =>
    prisma.passwordResetToken.deleteMany({ where: { id } }),
  resetPassword: async (tokenHash, passwordHash) => {
    const now = new Date();
    const token = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!token || token.usedAt || token.expiresAt <= now) {
      return false;
    }

    await revokeUserSessions(token.userId);

    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: token.userId },
        data: { password: passwordHash },
      });
      await transaction.token.deleteMany({ where: { userId: token.userId } });
      await transaction.passwordResetToken.updateMany({
        where: {
          userId: token.userId,
          id: { not: token.id },
          usedAt: null,
        },
        data: { usedAt: now },
      });

      return true;
    });
  },
};

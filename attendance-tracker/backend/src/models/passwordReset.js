const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');
const prisma = new PrismaClient();

class PasswordResetModel {
  static async createToken(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.passwordResetToken.deleteMany({ where: { userId } });

    return prisma.passwordResetToken.create({
      data: { userId, token, expiresAt }
    });
  }

  static async validateToken(token) {
    return prisma.passwordResetToken.findFirst({
      where: {
        token,
        expiresAt: { gt: new Date() }
      },
      include: { user: true }
    });
  }

  static async deleteToken(token) {
    return prisma.passwordResetToken.delete({ where: { token } });
  }

  static async cleanup() {
    return prisma.passwordResetToken.deleteMany({
      where: { expiresAt: { lt: new Date() } }
    });
  }
}

module.exports = PasswordResetModel;
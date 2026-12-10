const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class AuditModel {
  static async log({ action, userId, userName, details, ipAddress }) {
    return prisma.auditLog.create({
      data: { action, userId, userName, details, ipAddress }
    });
  }

  static async getByUserId(userId) {
    return prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
  }

  static async getAll(limit = 100) {
    return prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit
    });
}
}

module.exports = AuditModel;
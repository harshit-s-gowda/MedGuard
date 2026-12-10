const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class NotificationModel {
  static async create({ userId, type, title, message }) {
    return prisma.notification.create({
      data: { userId, type, title, message }
    });
  }

  static async markAsRead(id) {
    return prisma.notification.update({
      where: { id },
      data: { read: true, sentAt: new Date() }
    });
  }

  static async getByUserId(userId) {
    return prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
  }

  static async getUnread(userId) {
    return prisma.notification.findMany({
      where: { userId, read: false }
    });
  }

  static async createMultiple( notifications) {
    return prisma.notification.createMany({
      data: notifications
    });
  }
}

module.exports = NotificationModel;
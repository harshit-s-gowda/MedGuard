const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class ClassModel {
  static async create({ name, academicYear }) {
    return prisma.class.create({
      data: { name, academicYear }
    });
  }

  static async getById(id) {
    return prisma.class.findUnique({
      where: { id },
      include: { students: true, subjects: true }
    });
  }

  static async getAll() {
    return prisma.class.findMany({
      include: { students: true, subjects: true }
    });
  }

  static async update(id, data) {
    return prisma.class.update({
      where: { id },
      data
    });
  }

  static async delete(id) {
    return prisma.class.delete({ where: { id } });
  }
}

module.exports = ClassModel;
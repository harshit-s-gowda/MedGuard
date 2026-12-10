const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class SubjectModel {
  static async create({ name, code, classId }) {
    return prisma.subject.create({
      data: { name, code, classId }
    });
  }

  static async getById(id) {
    return prisma.subject.findUnique({
      where: { id },
      include: { class: true }
    });
  }

  static async getByClass(classId) {
    return prisma.subject.findMany({
      where: { classId }
    });
  }

  static async update(id, data) {
    return prisma.subject.update({
      where: { id },
      data
    });
  }

  static async delete(id) {
    return prisma.subject.delete({ where: { id } });
  }

  static async getAll() {
    return prisma.subject.findMany({ include: { class: true } });
  }
}

module.exports = SubjectModel;
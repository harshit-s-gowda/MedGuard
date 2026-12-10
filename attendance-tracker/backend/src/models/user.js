const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class UserModel {
  static async create({ collegeId, name, password, role, classId }) {
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    return prisma.user.create({
      data: { collegeId, name, passwordHash, role, classId }
    });
  }

  static async findByCollegeId(collegeId) {
    return prisma.user.findUnique({ where: { collegeId } });
  }

  static async findById(id) {
    return prisma.user.findUnique({ where: { id } });
  }

  static async verifyPassword(user, password) {
    if (!user || !user.passwordHash) return false;
    return bcrypt.compare(password, user.passwordHash);
  }

  static async updatePassword(id, newPassword) {
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(newPassword, saltRounds);
    return prisma.user.update({
      where: { id },
      data: { passwordHash }
    });
  }

  static async getByRoleAndClass(role, classId) {
    return prisma.user.findMany({
      where: { role, classId }
    });
  }

  static async getAllStudents(classId) {
    return prisma.user.findMany({
      where: { role: 'STUDENT', classId }
    });
  }

  static async delete(id) {
    return prisma.user.delete({ where: { id } });
  }
}

module.exports = UserModel;
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class SessionModel {
  static async create({ subjectId, classId, date, topic }) {
    return prisma.session.create({
      data: { subjectId, classId, date: new Date(date), topic }
    });
  }

  static async getBySubjectAndDate(subjectId, date) {
    return prisma.session.findUnique({
      where: {
        subjectId_classId_date: {
          subjectId,
          classId: (await prisma.subject.findUnique({ where: { id: subjectId } })).classId,
          date: new Date(date)
        }
      }
    });
  }

  static async getSessionsBySubject(subjectId) {
    return prisma.session.findMany({
      where: { subjectId },
      orderBy: { date: 'desc' }
    });
  }

  static async getSessionsByClassAndDateRange(classId, startDate, endDate) {
    return prisma.session.findMany({
      where: {
        classId,
        date: {
          gte: new Date(startDate),
          lte: new Date(endDate)
        }
      }
    });
  }

  static async delete(id) {
    return prisma.session.delete({ where: { id } });
  }
}

module.exports = SessionModel;
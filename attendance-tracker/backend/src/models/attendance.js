const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class AttendanceModel {
  static async record(studentId, sessionId, status, markedById) {
    return prisma.attendance.create({
      data: {
        studentId,
        sessionId,
        status,
        markedById
      }
    });
  }

  static async bulkRecord(records, markedById) {
    const data = records.map(r => ({
      studentId: r.studentId,
      sessionId: r.sessionId,
      status: r.status,
      markedById
    }));

    // Use upsert to handle both new and corrections
    const results = [];
    for (const record of data) {
      const result = await prisma.attendance.upsert({
        where: {
          studentId_sessionId: {
            studentId: record.studentId,
            sessionId: record.sessionId
          }
        },
        update: {
          status: record.status,
          markedById: record.markedById,
          markedAt: new Date()
        },
        create: record
      });
      results.push(result);
    }
    return results;
  }

  static async getByStudentAndSubject(studentId, subjectId) {
    return prisma.attendance.findMany({
      where: {
        studentId,
        session: { subjectId }
      },
      include: { session: true }
    });
  }

  static async getOverallByStudent(studentId) {
    return prisma.attendance.findMany({
      where: { studentId },
      include: { session: true }
    });
  }

  static async delete(id) {
    return prisma.attendance.delete({ where: { id } });
  }
}

module.exports = AttendanceModel;
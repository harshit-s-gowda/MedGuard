const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const SessionModel = require('../models/session');
const AttendanceModel = require('../models/attendance');
const AuditModel = require('../models/audit');
const NotificationModel = require('../models/notification');
const { authMiddleware, requireRole, requireOwnDataOrAdmin } = require('../middleware/auth');
const { calculateAttendanceStats, calculatePerSubjectAttendance } = require('../utils/attendanceCalculator');

// POST /api/attendance/session - Create a new session
router.post('/session', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { subjectId, classId, date, topic } = req.body;

    if (!subjectId || !classId || !date) {
      return res.status(400).json({ error: 'subjectId, classId, and date required' });
    }

    const session = await SessionModel.create({ subjectId, classId, date, topic });

    await AuditModel.log({
      action: 'SESSION_CREATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Created session for subject ${subjectId} on ${date}`,
      ipAddress: req.ip
    });

    res.status(201).json(session);
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/attendance/sessions/:classId - Get sessions for a class
router.get('/sessions/:classId', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { classId } = req.params;
    const { startDate, endDate, subjectId } = req.query;

    const where = { classId };
    if (subjectId) where.subjectId = subjectId;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate);
    }

    const sessions = await prisma.session.findMany({
      where,
      include: { subject: true },
      orderBy: { date: 'desc' }
    });

    res.json(sessions);
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/attendance/mark - Mark attendance for a session (bulk)
router.post('/mark', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { sessionId, records } = req.body;

    if (!sessionId || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'sessionId and records array required' });
    }

    // Verify session exists
    const session = await prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const attendanceRecords = records.map(r => ({
      studentId: r.studentId,
      sessionId,
      status: r.status,
      markedById: req.user.id
    }));

    const results = await AttendanceModel.bulkRecord(attendanceRecords, req.user.id);

    // Check for students who fell below 75% and create notifications
    for (const record of records) {
      const studentAttendance = await AttendanceModel.getByStudentAndSubject(
        record.studentId,
        session.subjectId
      );
      const attended = studentAttendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
      const total = studentAttendance.length;

      if (total > 0 && (attended / total) < 0.75) {
        await NotificationModel.create({
          userId: record.studentId,
          type: 'LOW_ATTENDANCE',
          title: 'Low Attendance Warning',
          message: `Your attendance for ${session.subject?.name || 'a subject'} has fallen below 75%. Current: ${Math.round((attended/total)*100)}%`
        });
      } else if (total > 0 && (attended / total) < 0.80 && (attended / total) >= 0.75) {
        await NotificationModel.create({
          userId: record.studentId,
          type: 'WARNING_ATTENDANCE',
          title: 'Attendance Warning',
          message: `Your attendance for ${session.subject?.name || 'a subject'} is approaching 75%. Current: ${Math.round((attended/total)*100)}%`
        });
      }
    }

    await AuditModel.log({
      action: 'ATTENDANCE_MARKED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Marked attendance for session ${sessionId} (${records.length} records)`,
      ipAddress: req.ip
    });

    res.json({ message: 'Attendance marked successfully', count: results.length });
  } catch (error) {
    console.error('Mark attendance error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/attendance/student/:studentId - Get attendance for a student (all subjects)
router.get('/student/:studentId', authMiddleware, requireOwnDataOrAdmin, async (req, res) => {
  try {
    const { studentId } = req.params;

    const student = await prisma.user.findUnique({
      where: { id: studentId },
      include: { class: { include: { subjects: true } } }
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Get all attendance records for this student
    const attendance = await AttendanceModel.getOverallByStudent(studentId);

    // Calculate overall stats
    const total = attendance.length;
    const attended = attendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
    const absent = attendance.filter(a => a.status === 'ABSENT').length;
    const late = attendance.filter(a => a.status === 'LATE').length;
    const excused = attendance.filter(a => a.status === 'EXCUSED').length;

    const overall = calculateAttendanceStats({ attended, total, absent, late, excused });

    // Calculate per-subject stats
    const subjectStats = [];
    for (const subject of student.class?.subjects || []) {
      const subjAttendance = attendance.filter(a => a.session.subjectId === subject.id);
      const subjAttended = subjAttendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
      const subjTotal = subjAttendance.length;

      const subjStats = calculateAttendanceStats({
        attended: subjAttended,
        total: subjTotal,
        absent: subjAttendance.filter(a => a.status === 'ABSENT').length,
        late: subjAttendance.filter(a => a.status === 'LATE').length,
        excused: subjAttendance.filter(a => a.status === 'EXCUSED').length
      });

      subjectStats.push({
        subjectId: subject.id,
        name: subject.name,
        code: subject.code,
        ...subjStats
      });
    }

    // Get detailed history
    const history = await prisma.attendance.findMany({
      where: { studentId },
      include: {
        session: {
          include: { subject: true }
        }
      },
      orderBy: { session: { date: 'desc' } }
    });

    res.json({
      student: {
        id: student.id,
        name: student.name,
        collegeId: student.collegeId,
        class: student.class?.name
      },
      overall,
      subjects: subjectStats,
      history: history.map(h => ({
        id: h.id,
        date: h.session.date,
        subject: h.session.subject.name,
        status: h.status,
        markedAt: h.markedAt
      }))
    });
  } catch (error) {
    console.error('Get student attendance error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/attendance/my-attendance - Student gets their own attendance
router.get('/my-attendance', authMiddleware, requireRole('STUDENT'), async (req, res) => {
  try {
    const studentId = req.user.id;

    const attendance = await AttendanceModel.getOverallByStudent(studentId);
    const student = await prisma.user.findUnique({
      where: { id: studentId },
      include: { class: { include: { subjects: true } } }
    });

    const total = attendance.length;
    const attended = attendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
    const absent = attendance.filter(a => a.status === 'ABSENT').length;
    const late = attendance.filter(a => a.status === 'LATE').length;
    const excused = attendance.filter(a => a.status === 'EXCUSED').length;

    const overall = calculateAttendanceStats({ attended, total, absent, late, excused });

    const subjectStats = [];
    for (const subject of student?.class?.subjects || []) {
      const subjAttendance = attendance.filter(a => a.session.subjectId === subject.id);
      const subjAttended = subjAttendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
      const subjTotal = subjAttendance.length;

      subjectStats.push({
        subjectId: subject.id,
        name: subject.name,
        code: subject.code,
        ...calculateAttendanceStats({
          attended: subjAttended,
          total: subjTotal,
          absent: subjAttendance.filter(a => a.status === 'ABSENT').length,
          late: subjAttendance.filter(a => a.status === 'LATE').length,
          excused: subjAttendance.filter(a => a.status === 'EXCUSED').length
        })
      });
    }

    const history = await prisma.attendance.findMany({
      where: { studentId },
      include: {
        session: {
          include: { subject: true }
        }
      },
      orderBy: { session: { date: 'desc' } }
    });

    res.json({
      student: {
        id: student.id,
        name: student.name,
        collegeId: student.collegeId,
        class: student.class?.name
      },
      overall,
      subjects: subjectStats,
      history: history.map(h => ({
        id: h.id,
        date: h.session.date,
        subject: h.session.subject.name,
        status: h.status,
        markedAt: h.markedAt
      }))
    });
  } catch (error) {
    console.error('Get my attendance error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/attendance/class/:classId/session/:sessionId - Get attendance for a specific session
router.get('/class/:classId/session/:sessionId', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { classId, sessionId } = req.params;

    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: { subject: true }
    });

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const students = await prisma.user.findMany({
      where: { classId, role: 'STUDENT' }
    });

    const attendance = await prisma.attendance.findMany({
      where: { sessionId },
      include: { student: true }
    });

    const attendanceMap = new Map(attendance.map(a => [a.studentId, a.status]));

    const records = students.map(student => ({
      studentId: student.id,
      name: student.name,
      collegeId: student.collegeId,
      status: attendanceMap.get(student.id) || null
    }));

    res.json({
      session: {
        id: session.id,
        date: session.date,
        subject: session.subject.name,
        topic: session.topic
      },
      records
    });
  } catch (error) {
    console.error('Get session attendance error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/attendance/:id - Delete attendance record (admin/teacher)
router.delete('/:id', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    await AttendanceModel.delete(req.params.id);

    await AuditModel.log({
      action: 'ATTENDANCE_DELETED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Deleted attendance record ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json({ message: 'Attendance record deleted' });
  } catch (error) {
    console.error('Delete attendance error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/attendance/report/:classId - Generate CSV report for a class
router.get('/report/:classId', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { classId } = req.params;
    const { subjectId, startDate, endDate, format = 'csv' } = req.query;

    const students = await prisma.user.findMany({
      where: { classId, role: 'STUDENT' },
      orderBy: { name: 'asc' }
    });

    const where = { classId };
    if (subjectId) where.subjectId = subjectId;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = new Date(startDate);
      if (endDate) where.date.lte = new Date(endDate);
    }

    const sessions = await prisma.session.findMany({
      where,
      include: { subject: true },
      orderBy: { date: 'asc' }
    });

    const attendance = await prisma.attendance.findMany({
      where: { session: { sessionId: { in: sessions.map(s => s.id) } } },
      include: { session: true, student: true }
    });

    if (format === 'csv') {
      const headers = ['Student Name', 'College ID'];
      sessions.forEach(s => headers.push(`${s.subject.name} (${new Date(s.date).toLocaleDateString()})`));
      headers.push('Overall %');

      const rows = [headers.join(',')];

      for (const student of students) {
        const row = [student.name, student.collegeId];
        let totalAttended = 0;
        let totalHeld = 0;

        for (const session of sessions) {
          const record = attendance.find(a => a.studentId === student.id && a.sessionId === session.id);
          const status = record ? record.status : 'NOT_MARKED';
          row.push(status);

          if (record && (record.status === 'PRESENT' || record.status === 'LATE')) {
            totalAttended++;
          }
          if (record) totalHeld++;
        }

        const overall = totalHeld > 0 ? ((totalAttended / totalHeld) * 100).toFixed(2) : 'N/A';
        row.push(overall);
        rows.push(row.join(','));
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="attendance-report-${classId}.csv"`);
      res.send(rows.join('\n'));
    } else {
      res.json({ students, sessions, attendance });
    }
  } catch (error) {
    console.error('Generate report error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
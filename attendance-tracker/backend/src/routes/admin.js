const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const UserModel = require('../models/user');
const ClassModel = require('../models/class');
const SubjectModel = require('../models/subject');
const SessionModel = require('../models/session');
const AuditModel = require('../models/audit');
const NotificationModel = require('../models/notification');
const { authMiddleware, requireRole } = require('../middleware/auth');
const { parseCSV } = require('../utils/csvParser');

// GET /api/admin/stats - Dashboard stats
router.get('/stats', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const [totalStudents, totalClasses, totalSubjects, totalSessions, recentAudit] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT' } }),
      prisma.class.count(),
      prisma.subject.count(),
      prisma.session.count(),
      prisma.auditLog.findMany({ take: 10, orderBy: { createdAt: 'desc' } })
    ]);

    // Students below 75%
    const students = await prisma.user.findMany({
      where: { role: 'STUDENT' },
      include: { attendance: true }
    });

    let below75 = 0;
    let warning65 = 0;

    for (const student of students) {
      const total = student.attendance.length;
      const attended = student.attendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
      if (total > 0) {
        const pct = (attended / total) * 100;
        if (pct < 75) below75++;
        else if (pct < 80) warning65++;
      }
    }

    res.json({
      totalStudents,
      totalClasses,
      totalSubjects,
      totalSessions,
      below75,
      warning65,
      recentActivity: recentAudit
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== CLASSES =====

// GET /api/admin/classes
router.get('/classes', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const classes = await ClassModel.getAll();
    res.json(classes);
  } catch (error) {
    console.error('Get classes error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/classes
router.post('/classes', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { name, academicYear } = req.body;
    if (!name || !academicYear) {
      return res.status(400).json({ error: 'Name and academic year required' });
    }

    const cls = await ClassModel.create({ name, academicYear });

    await AuditModel.log({
      action: 'CLASS_CREATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Created class: ${name} (${academicYear})`,
      ipAddress: req.ip
    });

    res.status(201).json(cls);
  } catch (error) {
    console.error('Create class error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/classes/:id
router.put('/classes/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const cls = await ClassModel.update(req.params.id, req.body);

    await AuditModel.log({
      action: 'CLASS_UPDATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Updated class ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json(cls);
  } catch (error) {
    console.error('Update class error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/classes/:id
router.delete('/classes/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    await ClassModel.delete(req.params.id);

    await AuditModel.log({
      action: 'CLASS_DELETED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Deleted class ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json({ message: 'Class deleted' });
  } catch (error) {
    console.error('Delete class error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== SUBJECTS =====

// GET /api/admin/subjects
router.get('/subjects', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { classId } = req.query;
    const subjects = classId
      ? await SubjectModel.getByClass(classId)
      : await SubjectModel.getAll();
    res.json(subjects);
  } catch (error) {
    console.error('Get subjects error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/subjects
router.post('/subjects', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { name, code, classId } = req.body;
    if (!name || !classId) {
      return res.status(400).json({ error: 'Name and classId required' });
    }

    const subject = await SubjectModel.create({ name, code, classId });

    await AuditModel.log({
      action: 'SUBJECT_CREATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Created subject: ${name} for class ${classId}`,
      ipAddress: req.ip
    });

    res.status(201).json(subject);
  } catch (error) {
    console.error('Create subject error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/subjects/:id
router.put('/subjects/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const subject = await SubjectModel.update(req.params.id, req.body);

    await AuditModel.log({
      action: 'SUBJECT_UPDATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Updated subject ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json(subject);
  } catch (error) {
    console.error('Update subject error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/subjects/:id
router.delete('/subjects/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    await SubjectModel.delete(req.params.id);

    await AuditModel.log({
      action: 'SUBJECT_DELETED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Deleted subject ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json({ message: 'Subject deleted' });
  } catch (error) {
    console.error('Delete subject error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== STUDENTS =====

// GET /api/admin/students
router.get('/students', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { classId, search } = req.query;

    let where = { role: 'STUDENT' };
    if (classId) where.classId = classId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { collegeId: { contains: search, mode: 'insensitive' } }
      ];
    }

    const students = await prisma.user.findMany({
      where,
      include: { class: true },
      orderBy: { name: 'asc' }
    });

    // Add attendance summary for each student
    const studentsWithStats = await Promise.all(students.map(async (student) => {
      const attendance = await prisma.attendance.findMany({ where: { studentId: student.id } });
      const total = attendance.length;
      const attended = attendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
      return {
        ...student,
        passwordHash: undefined,
        attendanceSummary: { total, attended, percentage: total > 0 ? ((attended / total) * 100).toFixed(2) : 'N/A' }
      };
    }));

    res.json(studentsWithStats);
  } catch (error) {
    console.error('Get students error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/students - Add single student
router.post('/students', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { collegeId, name, password, classId } = req.body;
    if (!collegeId || !name || !password || !classId) {
      return res.status(400).json({ error: 'All fields required' });
    }

    const existing = await UserModel.findByCollegeId(collegeId);
    if (existing) {
      return res.status(409).json({ error: 'College ID already exists' });
    }

    const student = await UserModel.create({ collegeId, name, password, role: 'STUDENT', classId });

    await AuditModel.log({
      action: 'STUDENT_CREATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Created student: ${name} (${collegeId})`,
      ipAddress: req.ip
    });

    // Send welcome notification with credentials
    await NotificationModel.create({
      userId: student.id,
      type: 'PASSWORD_RESET',
      title: 'Welcome! Your account has been created',
      message: `Your college ID: ${collegeId}. Please log in and change your password.`
    });

    res.status(201).json({
      id: student.id,
      collegeId: student.collegeId,
      name: student.name,
      role: student.role,
      classId: student.classId
    });
  } catch (error) {
    console.error('Create student error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/students/bulk - Bulk import students from CSV
router.post('/students/bulk', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { csvData, classId } = req.body;
    if (!csvData || !classId) {
      return res.status(400).json({ error: 'csvData and classId required' });
    }

    const records = parseCSV(csvData);
    const results = { created: 0, skipped: 0, errors: [] };

    for (const record of records) {
      const { collegeId, name } = record;
      if (!collegeId || !name) {
        results.errors.push({ record, error: 'Missing collegeId or name' });
        results.skipped++;
        continue;
      }

      const existing = await UserModel.findByCollegeId(collegeId);
      if (existing) {
        results.errors.push({ record, error: 'College ID already exists' });
        results.skipped++;
        continue;
      }

      // Generate random password
      const password = Math.random().toString(36).slice(-8);
      await UserModel.create({ collegeId, name, password, role: 'STUDENT', classId });
      results.created++;
    }

    await AuditModel.log({
      action: 'STUDENTS_BULK_IMPORT',
      userId: req.user.id,
      userName: req.user.name,
      details: `Imported ${results.created} students, skipped ${results.skipped}`,
      ipAddress: req.ip
    });

    res.json(results);
  } catch (error) {
    console.error('Bulk import error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/students/:id
router.put('/students/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { name, classId, active } = req.body;
    const student = await prisma.user.update({
      where: { id: req.params.id },
      data: { name, classId, active }
    });

    await AuditModel.log({
      action: 'STUDENT_UPDATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Updated student ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json({ id: student.id, name: student.name, classId: student.classId });
  } catch (error) {
    console.error('Update student error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/students/:id
router.delete('/students/:id', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    await UserModel.delete(req.params.id);

    await AuditModel.log({
      action: 'STUDENT_DELETED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Deleted student ${req.params.id}`,
      ipAddress: req.ip
    });

    res.json({ message: 'Student deleted' });
  } catch (error) {
    console.error('Delete student error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== AUDIT LOGS =====

// GET /api/admin/audit-logs
router.get('/audit-logs', authMiddleware, requireRole('ADMIN'), async (req, res) => {
  try {
    const { limit = 100, action, userId } = req.query;

    let where = {};
    if (action) where.action = action;
    if (userId) where.userId = userId;

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit)
    });

    res.json(logs);
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== NOTIFICATIONS =====

// GET /api/admin/notifications
router.get('/notifications', authMiddleware, async (req, res) => {
  try {
    const notifications = await NotificationModel.getByUserId(req.user.id);
    res.json(notifications);
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/admin/notifications/:id/read
router.put('/notifications/:id/read', authMiddleware, async (req, res) => {
  try {
    const notification = await NotificationModel.markAsRead(req.params.id);
    res.json(notification);
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
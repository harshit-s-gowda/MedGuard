const express = require('express');
const router = express.Router();
const UserModel = require('../models/user');
const PasswordResetModel = require('../models/passwordReset');
const AuditModel = require('../models/audit');
const NotificationModel = require('../models/notification');
const { generateToken, authMiddleware, requireRole } = require('../middleware/auth');
const crypto = require('crypto');

// POST /api/auth/register - Admin creates new user
router.post('/register', authMiddleware, requireRole('ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const { collegeId, name, password, role, classId } = req.body;

    if (!collegeId || !name || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (['ADMIN', 'TEACHER'].includes(role) && !classId) {
      return res.status(400).json({ error: 'classId required for teachers' });
    }

    const existing = await UserModel.findByCollegeId(collegeId);
    if (existing) {
      return res.status(409).json({ error: 'College ID already exists' });
    }

    const user = await UserModel.create({ collegeId, name, password, role, classId });

    await AuditModel.log({
      action: 'USER_CREATED',
      userId: req.user.id,
      userName: req.user.name,
      details: `Created ${role}: ${name} (${collegeId})`,
      ipAddress: req.ip
    });

    res.status(201).json({
      id: user.id,
      collegeId: user.collegeId,
      name: user.name,
      role: user.role,
      classId: user.classId
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { collegeId, password } = req.body;

    if (!collegeId || !password) {
      return res.status(400).json({ error: 'College ID and password required' });
    }

    const user = await UserModel.findByCollegeId(collegeId);
    if (!user) {
      await AuditModel.log({
        action: 'LOGIN_FAILED',
        details: `Invalid college ID: ${collegeId}`,
        ipAddress: req.ip
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await UserModel.verifyPassword(user, password);
    if (!valid) {
      await AuditModel.log({
        action: 'LOGIN_FAILED',
        userId: user.id,
        userName: user.name,
        details: 'Invalid password',
        ipAddress: req.ip
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user);

    await AuditModel.log({
      action: 'LOGIN_SUCCESS',
      userId: user.id,
      userName: user.name,
      details: 'User logged in',
      ipAddress: req.ip
    });

    res.json({
      token,
      user: {
        id: user.id,
        collegeId: user.collegeId,
        name: user.name,
        role: user.role,
        classId: user.classId
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/me - Get current user
router.get('/me', authMiddleware, async (req, res) => {
  try {
    res.json({
      id: req.user.id,
      collegeId: req.user.collegeId,
      name: req.user.name,
      role: req.user.role,
      classId: req.user.classId
    });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/forgot-password - Request password reset
router.post('/forgot-password', async (req, res) => {
  try {
    const { collegeId } = req.body;

    if (!collegeId) {
      return res.status(400).json({ error: 'College ID required' });
    }

    const user = await UserModel.findByCollegeId(collegeId);
    if (!user) {
      // Don't reveal if user exists
      return res.json({ message: 'If the account exists, a reset link will be sent' });
    }

    const resetToken = await PasswordResetModel.createToken(user.id);

    // In production, send email with reset link
    // For now, return token in response (dev only)
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${resetToken.token}`;

    await NotificationModel.create({
      userId: user.id,
      type: 'PASSWORD_RESET',
      title: 'Password Reset Request',
      message: `Click here to reset your password: ${resetUrl}`
    });

    await AuditModel.log({
      action: 'PASSWORD_RESET_REQUESTED',
      userId: user.id,
      userName: user.name,
      details: 'Password reset token generated',
      ipAddress: req.ip
    });

    // In production, don't return token - send via email only
    res.json({
      message: 'Password reset link sent (check notifications)',
      resetUrl: process.env.NODE_ENV === 'development' ? resetUrl : undefined
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/reset-password - Reset password with token
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ error: 'Token and new password required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const resetRecord = await PasswordResetModel.validateToken(token);
    if (!resetRecord) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    await UserModel.updatePassword(resetRecord.user.id, newPassword);
    await PasswordResetModel.deleteToken(token);

    await AuditModel.log({
      action: 'PASSWORD_RESET_COMPLETED',
      userId: resetRecord.user.id,
      userName: resetRecord.user.name,
      details: 'Password successfully reset',
      ipAddress: req.ip
    });

    await NotificationModel.create({
      userId: resetRecord.user.id,
      type: 'PASSWORD_RESET',
      title: 'Password Changed',
      message: 'Your password has been successfully reset.'
    });

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/change-password - Change password (authenticated)
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const user = await UserModel.findById(req.user.id);
    const valid = await UserModel.verifyPassword(user, currentPassword);

    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    await UserModel.updatePassword(req.user.id, newPassword);

    await AuditModel.log({
      action: 'PASSWORD_CHANGED',
      userId: req.user.id,
      userName: req.user.name,
      details: 'User changed their password',
      ipAddress: req.ip
    });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/logout
router.post('/logout', authMiddleware, async (req, res) => {
  try {
    await AuditModel.log({
      action: 'LOGOUT',
      userId: req.user.id,
      userName: req.user.name,
      details: 'User logged out',
      ipAddress: req.ip
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
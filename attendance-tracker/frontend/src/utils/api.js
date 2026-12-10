// API utility for making requests to the backend
const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export async function fetchWithAuth(endpoint, options = {}) {
  const token = localStorage.getItem('token');

  const defaultHeaders = {
    'Content-Type': 'application/json',
  };

  if (token) {
    defaultHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || 'Request failed');
  }

  return response.json();
}

// Auth API
export const authAPI = {
  login: (credentials) => fetchWithAuth('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),

  register: (userData) => fetchWithAuth('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData),
  }),

  me: () => fetchWithAuth('/api/auth/me'),

  logout: () => fetchWithAuth('/api/auth/logout', {
    method: 'POST',
  }),
};

// Attendance API
export const attendanceAPI = {
  getMyAttendance: () => fetchWithAuth('/api/attendance/my-attendance'),

  getStudentAttendance: (studentId) => fetchWithAuth(`/api/attendance/student/${studentId}`),

  getSessions: (classId) => fetchWithAuth(`/api/attendance/sessions/${classId}`),

  getClassSessionAttendance: (classId, sessionId) =>
    fetchWithAuth(`/api/attendance/class/${classId}/session/${sessionId}`),

  markAttendance: (sessionId, records) => fetchWithAuth('/api/attendance/mark', {
    method: 'POST',
    body: JSON.stringify({ sessionId, records }),
  }),
};

// Admin API
export const adminAPI = {
  getStudents: () => fetchWithAuth('/api/admin/students'),

  getClasses: () => fetchWithAuth('/api/admin/classes'),

  getSubjects: (classId) => fetchWithAuth(`/api/admin/subjects${classId ? `?classId=${classId}` : ''}`),

  getNotifications: () => fetchWithAuth('/api/admin/notifications'),

  getAuditLogs: (limit = 10) => fetchWithAuth(`/api/admin/audit-logs?limit=${limit}`),

  bulkImportStudents: (csvData, classId) => fetchWithAuth('/api/admin/students/bulk', {
    method: 'POST',
    body: JSON.stringify({ csvData, classId }),
  }),

  createSession: (sessionData) => fetchWithAuth('/api/admin/sessions', {
    method: 'POST',
    body: JSON.stringify(sessionData),
  }),

  createSubject: (subjectData) => fetchWithAuth('/api/admin/subjects', {
    method: 'POST',
    body: JSON.stringify(subjectData),
  }),

  createClass: (classData) => fetchWithAuth('/api/admin/classes', {
    method: 'POST',
    body: JSON.stringify(classData),
  }),
};
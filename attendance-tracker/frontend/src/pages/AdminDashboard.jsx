import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { calculatePerSubjectAttendance } from '../utils/attendanceCalculator';
import { Chart as ChartJS, LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { adminAPI } from '../utils/api';

ChartJS.register(LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

export default function AdminDashboard() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [lowAttendanceAlerts, setLowAttendanceAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch data on mount
  useEffect(() => {
    if (!user) return;

    Promise.all([
      adminAPI.getStudents(),
      adminAPI.getClasses(),
      adminAPI.getSubjects(),
      adminAPI.getNotifications(),
      adminAPI.getAuditLogs(10)
    ]).then(([studentsData, classesData, subjectsData, notificationsData, auditData]) => {
      setStudents(studentsData);
      setClasses(classesData);
      setSubjects(subjectsData);
      setNotifications(notificationsData);
      setLowAttendanceAlerts(auditData);
    });

    // Poll for notifications
    const interval = setInterval(() => {
      adminAPI.getNotifications().then(data => setNotifications(data));
    }, 30000);

    return () => clearInterval(interval);
  }, [user]);

  // Calculate attendance stats per student
  useEffect(() => {
    if (!students || students.length === 0) return;

    const calculateStudentStats = async (student) => {
      const attendance = await fetch('/api/attendance/student/' + student.id, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      }).then(res => res.json());

      const overall = attendance.overall;
      return {
        ...student,
        attendanceSummary: {
          total: attendance.history.length,
          attended: attendance.history.filter(h => h.status === 'PRESENT' || h.status === 'LATE').length,
          percentage: overall.percentage,
          isBelowThreshold: overall.isBelowThreshold,
          needsAttention: overall.needsAttention
        }
      };
    };

    Promise.all(students.map(calculateStudentStats)).then(data => setStudents(data));
    setLoading(false);
  }, [students]);

  const classesNeeded = (attended, total) => {
    if (total === 0) return 0;
    return Math.ceil(3 * total - 4 * attended);
  };

  const maxMissable = (attended, total) => {
    if (total === 0 || (attended / total) < 0.75) return 0;
    return Math.floor((4 * attended - 3 * total) / 3);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M2 12h20M4.93 4.93l2.83 2.83a2 2 0 0 1 0 2.83L4.93 21.07a2 2 0 0 1-2.83 0L1.1 17.37a2 2 0 0 1 0-2.83l2.83-2.83a2 2 0 0 1 2.83 0z" />
              <circle cx="12" cy="12" r="10" />
            </svg>
          </div>
          <h3 className="text-xl font-medium mb-2">Admin Dashboard</h3>
          <p className="text-gray-600">Loading admin data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header>
        <div className="logo">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-2 8-10V5l-8-3-8 3v7c0 8 8 10 8 10z" />
            <line x1="9" y1="21" x2="9" y2="14" />
            <line x1="15" y1="21" x2="15" y2="14" />
          </svg>
          Admin Dashboard
        </div>
        <div>
          Welcome, {user.name}!
          <span className="ml-3 text-sm text-gray-500 cursor-pointer" onClick={() => { localStorage.clear(); window.location.href='/login'; }}>
            Logout
          </span>
        </div>
      </header>

      <main>
        {/* Stats Overview */}
        <section className="mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4">
              <div className="text-2xl font-bold text-primary" id="total-students">{students.length}</div>
              <div className="text-sm text-gray-500 mt-1">Total Students</div>
            </div>
            <div className="card p-4">
              <div className="text-2xl font-bold text-success" id="total-classes">{classes.length}</div>
              <div className="text-sm text-gray-500 mt-1">Total Classes</div>
            </div>
            <div className="card p-4">
              <div className="text-2xl font-bold text-warning" id="total-subjects">{subjects.length}</div>
              <div className="text-sm text-gray-500 mt-1">Total Subjects</div>
            </div>
            <div className="card p-4">
              <div className="text-2xl font-bold text-danger" id="students-below-75">{lowAttendanceAlerts.length}</div>
              <div className="text-sm text-gray-500 mt-1">Below 75%</div>
            </div>
          </div>
        </section>

        {/* Students List */}
        <section className="mb-6">
          <h3 className="text-lg font-medium mb-4">Student List</h3>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>College ID</th>
                  <th>Class</th>
                  <th>Attendance %</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student, idx) => (
                  <tr key={idx}>
                    <td>{student.name}</td>
                    <td>{student.collegeId}</td>
                    <td>{student.class?.name || 'N/A'}</td>
                    <td>
                      <span className={student.attendanceSummary?.isBelowThreshold ? 'text-danger' : 'text-success'}>{student.attendanceSummary?.percentage}%</span>
                    </td>
                    <td>
                      {student.attendanceSummary?.isBelowThreshold && (
                        <span className="badge badge-present">Below 75%</span>
                      )}
                      {!student.attendanceSummary?.isBelowThreshold && (
                        <span className="badge badge-absent">Above 75%</span>
                      )}
                    </td>
                    <td>
                      <button
                        onClick={() => window.location.href = `/admin/students/${student.id}`}
                        className="text-primary text-sm underline"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Low Attendance Alerts */}
        {lowAttendanceAlerts.length > 0 && (
          <section className="mb-6">
            <h3 className="text-lg font-medium mb-4">⚠️ Students Below 75% Attendance</h3>
            <div className="space-y-3">
              {lowAttendanceAlerts.map((alert, idx) => (
                <div key={idx} className="alert alert-danger p-3 rounded">
                  <div className="font-medium">{alert.user?.name} ({alert.user?.collegeId})</div>
                  <div className="text-sm mt-1">Attendance: {alert.percentage}%</div>
                  <div className="text-xs mt-1">Classes needed: {alert.classesNeeded}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Audit Logs */}
        <section>
          <h3 className="text-lg font-medium mb-4">Recent Audit Logs</h3>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>User</th>
                  <th>Details</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {lowAttendanceAlerts.slice(0, 10).map((log, idx) => (
                  <tr key={idx}>
                    <td>{log.action}</td>
                    <td>{log.userName || 'System'}</td>
                    <td>{log.details || 'No details'}</td>
                    <td>{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="text-center text-sm text-gray-500 py-4">
        Admin Dashboard v1.0
      </footer>
    </div>
  );
}
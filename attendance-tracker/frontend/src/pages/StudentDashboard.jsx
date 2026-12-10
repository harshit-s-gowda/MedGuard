import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { calculateAttendanceStats, calculatePerSubjectAttendance } from '../utils/attendanceCalculator';
import { Chart as ChartJS, LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { attendanceAPI } from '../utils/api';

ChartJS.register(LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

export default function StudentDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  // Show loading if user is not authenticated
  if (!user) {
    return null;
  }

  useEffect(() => {
    if (!user) return;

    // Get attendance for all sessions
    attendanceAPI.getMyAttendance()
      .then(data => {
        setStats(data.overall);
        setSubjects(data.subjects);
        setHistory(data.history);
        setLoading(false);
      })
      .catch(err => console.error('Error fetching attendance:', err));

    // Fetch attendance history
    attendanceAPI.getStudentAttendance(user.id)
      .then(data => {
        // History is already included, but we can also fetch detailed records
        setHistory(data.history || []);
      })
      .catch(err => console.error('Error:', err));

    // Subscribe to notification changes via polling
    const interval = setInterval(() => {
      fetch(`${import.meta.env.VITE_API_URL || ''}/api/admin/notifications`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`
        }
      })
        .then(res => res.json())
        .then(data => {
          // Handle notifications
        })
        .catch(err => console.error('Notification error:', err));
    }, 30000);

    return () => clearInterval(interval);
  }, [user]);

  if (loading || !stats) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M2 12h20M4.93 4.93l2.83 2.83a2 2 0 0 1 0 2.83L4.93 21.07a2 2 0 0 1-2.83 0L1.1 17.37a2 2 0 0 1 0-2.83l2.83-2.83a2 2 0 0 1 2.83 0z" />
              <circle cx="12" cy="12" r="10" />
            </svg>
          </div>
          <h3 className="text-xl font-medium mb-2">Attendance Tracker</h3>
          <p className="text-gray-600">Loading attendance data...</p>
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
          Student Attendance Tracker
        </div>
        <div>
          Welcome, {user.name}!
          <span className="ml-3 text-sm text-gray-500 cursor-pointer" onClick={() => { localStorage.clear(); window.location.href='/login'; }}>
            Logout
          </span>
        </div>
      </header>

      <main>
        {/* Overall Stats */}
        <section className="mb-6">
          {stats && (
            <div className="dashboard-grid">
              <div className="card stat-card">
                <div className="stat-value danger" id="overall-pct">{stats.percentage}%</div>
                <div className="text-sm text-gray-500">Overall Attendance</div>
              </div>

              {stats.isBelowThreshold && (
                <div className="alert alert-danger">
                  <strong>⚠️ Attendance Below 75%</strong><br/>
                  Classes needed to reach 75%: {stats.classesNeededFor75}
                </div>
              )}

              {!stats.isBelowThreshold && stats.isNearThreshold && (
                <div className="alert alert-warning">
                  <strong>⚠️ Attendance Near Threshold</strong><br/>
                  Classes you can still miss while staying above 75%: {stats.maxMissableWhileAt75}
                </div>
              )}

              {!stats.isBelowThreshold && !stats.isNearThreshold && (
                <div className="alert alert-success">
                  <strong>✅ Good Attendance!</strong> Above 75%
                </div>
              )}
            </div>
          )}
        </section>

        {/* Per Subject Stats */}
        <section className="mb-6">
          {subjects.length > 0 && (
            <div className="dashboard-grid">
              {subjects.map((subject, index) => (
                <div key={index} className="card stat-card">
                  <div className="stat-value {subject.warning}" style={{ color: subject.warning === 'danger' ? '#ef4444' : subject.warning === 'warning' ? '#f59e0b' : '#10b981' }}>
                    {subject.percentage}%
                  </div>
                  <div className="text-xs text-gray-500 mb-1">{subject.name}</div>
                  <div className="text-xs font-medium">
                    {subject.classNeededFor75 > 0 ? `Need ${subject.classNeededFor75} more` : subject.maxMissableWhileAt75 > 0 ? `Can miss ${subject.maxMissableWhileAt75}` : 'At 75%+'}
                  </div>
                  {subject.isBelowThreshold && (
                    <div className="mt-2 text-xs text-danger">Below 75% threshold</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Attendance History */}
        <section className="mb-6">
          <h3 className="text-lg font-medium mb-4">Attendance History</h3>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h, idx) => (
                  <tr key={idx}>
                    <td>{new Date(h.session.date).toLocaleDateString()}</td>
                    <td>{h.session.subject.name}</td>
                    <td>
                      <span className={`badge badge-${h.status.toLowerCase()}`}>
                        {h.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Projected Attendance Calculator */}
        <section>
          <h3 className="text-lg font-medium mb-4">Projected Attendance</h3>
          <div className="card p-4">
            <div className="form-group">
              <label>Current attended classes</label>
              <input type="number" id="current-attended" className="form-control" min="0" placeholder="e.g., 15" />
            </div>
            <div className="form-group">
              <label>Total classes held</label>
              <input type="number" id="total-classes" className="form-control" min="1" placeholder="e.g., 25" />
            </div>
            <button
              onClick={calculateProjection}
              className="btn btn-primary w-full py-2 rounded-lg mt-3"
            >
              Calculate
            </button>
          </div>
        </section>
      </main>

      <footer className="text-center text-sm text-gray-500 py-4">
        Student Attendance Tracker v1.0
      </footer>
    </div>
  );
}

function calculateProjection() {
  const attended = parseInt(document.getElementById('current-attended')?.value || '0');
  const total = parseInt(document.getElementById('total-classes')?.value || '0');

  if (!attended || !total) {
    alert('Please enter both values');
    return;
  }

  const pct = ((attended / total) * 100).toFixed(2);
  const needed = ((Math.ceil(3 * total - 4 * attended)) > 0 ? Math.ceil(3 * total - 4 * attended) : 0);
  const canMiss = total > 0 && (attended / total) >= 0.75
    ? Math.floor((4 * attended - 3 * total) / 3) : 0;

  const percentage = Math.round(pct * 100) / 100;
  let message = `Current attendance: ${percentage}%\n`;

  if (percentage < 75) {
    message += `Below 75% threshold.\n`;
    message += `Classes needed to reach 75%: ${needed}\n`;
  } else {
    message += `Above 75% threshold.\n`;
    message += `Can still miss ${canMiss} classes while staying at 75%+\n`;
  }

  alert(message);
}
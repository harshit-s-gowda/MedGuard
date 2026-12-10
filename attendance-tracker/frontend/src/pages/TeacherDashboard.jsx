import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { calculateAttendanceStats, calculatePerSubjectAttendance } from '../utils/attendanceCalculator';
import { Chart as ChartJS, LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { attendanceAPI, adminAPI } from '../utils/api';

ChartJS.register(LineElement, PointElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [showMarkModal, setShowMarkModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  // Show loading if user is not authenticated
  if (!user) {
    return null;
  }

  // Fetch data
  useEffect(() => {
    if (!user) return;

    // Load sessions
    attendanceAPI.getSessions(user.classId)
      .then(data => {
        setSessions(data);
        setLoading(false);
      })
      .catch(err => console.error('Error:', err));

    // Load subjects
    adminAPI.getSubjects(user.classId)
      .then(data => setSubjects(data))
      .catch(err => console.error('Error:', err));
  }, [user, user.classId]);

  // Load attendance for selected session
  useEffect(() => {
    if (!selectedSession || !user) return;

    attendanceAPI.getClassSessionAttendance(user.classId, selectedSession)
      .then(data => setAttendanceRecords(data.records))
      .catch(err => console.error('Error:', err));
  }, [selectedSession, user]);

  // Handle bulk attendance marking
  const handleMarkAttendance = async (records) => {
    try {
      await attendanceAPI.markAttendance(selectedSession, records);

      // Refresh data
      setAttendanceRecords([]);
      setSelectedSession(null);
      setShowMarkModal(false);

      alert('Attendance marked successfully');
    } catch (err) {
      console.error('Error marking attendance:', err);
      alert('Error marking attendance');
    }
  };

  const handleBulkImport = async (csvData) => {
    try {
      await adminAPI.bulkImportStudents(csvData, user.classId);

      alert('Bulk import completed');
      setShowBulkImport(false);
    } catch (err) {
      console.error('Error:', err);
      alert('Error during bulk import');
    }
  };

  return (
    <div className="app-container">
      <header>
        <div className="logo">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-2 8-10V5l-8-3-8 3v7c0 8 8 10 8 10z" />
            <line x1="9" y1="21" x2="9" y2="14" />
            <line x1="15" y1="21" x2="15" y2="14" />
          </svg>
          Teacher Dashboard
        </div>
        <div>
          Welcome, {user.name}!
          <span className="ml-3 text-sm text-gray-500 cursor-pointer" onClick={() => { localStorage.clear(); window.location.href='/login'; }}>
            Logout
          </span>
        </div>
      </header>

      <main>
        {/* Sessions & Subject Selection */}
        <section className="mb-6">
          <div className="card p-4">
            <div className="form-group">
              <label>Select Session</label>
              <select
                onChange={(e) => {
                  setSelectedSubject(null);
                  setSelectedSession(e.target.value);
                  setAttendanceRecords([]);
                }}
                className="form-control"
              >
                <option value="">-- Select Session --</option>
                {sessions.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.topic || `Session - ${new Date(s.date).toLocaleDateString()}`} - {s.subject?.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedSession && (
              <div className="form-group">
                <label>Select Subject</label>
                <select
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="form-control"
                >
                  <option value="">-- All Subjects --</option>
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {/* Attendance Table */}
        {selectedSession && (
          <section className="mb-6">
            <h3 className="text-lg font-medium mb-4">
              Attendance for {selectedSession ? (selectedSession.topic || 'Session') : 'Selected Session'}
            </h3>

            {selectedSession && attendanceRecords.length > 0 && (
              <div>
                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>College ID</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceRecords.map((record, idx) => (
                      <tr key={idx}>
                        <td>{record.student?.name}</td>
                        <td>{record.student?.collegeId}</td>
                        <td>
                          <select
                            className="form-control form-control-sm"
                            style={{ width: '150px' }}
                            value={record.status || ''}
                            onChange={() => {}}
                          >
                            <option value="PRESENT" selected={record.status === 'PRESENT'}>Present</option>
                            <option value="ABSENT" selected={record.status === 'ABSENT'}>Absent</option>
                            <option value="LATE" selected={record.status === 'LATE'}>Late</option>
                            <option value="EXCUSED" selected={record.status === 'EXCUSED'}>Excused</option>
                          </select>
                        </td>
                        <td>
                          <button
                            onClick={() => {
                              // Update single record
                              alert('Update functionality - save record');
                            }}
                            className="btn btn-sm btn-primary"
                          >
                            Update
                          </button>
                          <button
                            onClick={() => {
                              // Delete record
                              alert('Delete functionality');
                            }}
                            className="btn btn-sm btn-danger"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {attendanceRecords.length === 0 && (
              <p className="text-gray-500">No attendance records yet. Mark attendance above.</p>
            )}
          </section>
        )}

        {/* Mark Attendance Modal */}
        {showMarkModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-xl">
              <h3 className="text-xl font-bold mb-4">Mark Attendance</h3>
              <p className="text-gray-600 mb-4">
                Session: {selectedSession ? (selectedSession.topic || 'Session') : 'Select a session'}
              </p>

              <div className="space-y-3" id="student-list">
                {/* Students will be loaded dynamically */}
              </div>

              <div className="mt-6 flex gap-2">
                <button
                  onClick={() => setShowMarkModal(false)}
                  className="flex-1 btn btn-danger"
                >
                  Cancel
                </button>
                <button
                  onClick={handleMarkAttendance}
                  className="flex-1 btn btn-primary"
                >
                  Mark All
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Import */}
        {showBulkImport && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg p-6 max-w-md w-full shadow-xl">
              <h3 className="text-xl font-bold mb-4">Bulk Import Students</h3>
              <p className="text-gray-600 mb-4">
                Import students from CSV (format: collegeId,name)
              </p>

              <textarea
                rows={4}
                className="w-full px-4 py-3 border rounded-lg mb-4 form-control"
                placeholder="collegeId,name\n2024001,John Doe"
              ></textarea>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowBulkImport(false)}
                  className="flex-1 btn btn-danger"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    const csvData = event.target.previousElementSibling?.value || '';
                    handleBulkImport(csvData);
                  }}
                  className="flex-1 btn btn-primary"
                >
                  Import
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bulk Import Button */}
        <div className="mb-4">
          <button
            onClick={() => setShowBulkImport(true)}
            className="btn btn-primary"
          >
            Bulk Import Students
          </button>
        </div>

        {/* Attendance Summary */}
        {subjects.length > 0 && (
          <section className="mb-6">
            <h3 className="text-lg font-medium mb-4">Attendance by Subject</h3>
            <div className="grid grid-cols-2 gap-3">
              {subjects.map((subject, idx) => (
                <div key={idx} className="card p-4">
                  <h4 className="font-medium mb-2">{subject.name}</h4>
                  <p className="text-sm text-gray-500">Code: {subject.code}</p>
                  <p className="text-xs text-gray-400">Sessions: {subject.sessions?.length || 0}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="text-center text-sm text-gray-500 py-4">
        Teacher Attendance Tracker v1.0
      </footer>
    </div>
  );
}
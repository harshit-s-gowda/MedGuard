import { createContext, useContext, useState, useEffect } from 'react';

const AttendanceContext = createContext();

export const AttendanceProvider = ({ children }) => {
  const [attendance, setAttendance] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Attendance data is loaded per-component based on user
    setLoading(false);
  }, []);

  const updateAttendance = (newAttendance) => {
    setAttendance(newAttendance);
  };

  const clearAttendance = () => {
    setAttendance(null);
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  return (
    <AttendanceContext.Provider value={{ attendance, updateAttendance, clearAttendance }}>
      {children}
    </AttendanceContext.Provider>
  );
};

export const useAttendance = () => useContext(AttendanceContext);
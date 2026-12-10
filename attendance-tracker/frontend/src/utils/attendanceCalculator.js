// Frontend attendance calculation utilities
// Same logic as backend but can be used independently

export function calculateAttendancePercentage(attended, total) {
  if (total === 0) return 100;
  return Math.round((attended / total) * 100 * 100) / 100;
}

export function classesNeededToReach75(attended, total) {
  if (total === 0) return 0;
  const percentage = attended / total;
  if (percentage >= 0.75) return 0;
  return Math.ceil(3 * total - 4 * attended);
}

export function maxMissableClassesAt75(attended, total) {
  if (total === 0 || attended / total < 0.75) return 0;
  return Math.floor((4 * attended - 3 * total) / 3);
}

export function calculateAttendanceStats({ attended, total, absent = 0, late = 0, excused = 0 }) {
  const percentage = calculateAttendancePercentage(attended, total);
  const isBelowThreshold = percentage < 75;
  const isNearThreshold = percentage >= 65 && percentage < 75;
  const classesNeededFor75 = isBelowThreshold ? classesNeededToReach75(attended, total) : 0;
  const maxMissableWhileAt75 = !isBelowThreshold ? maxMissableClassesAt75(attended, total) : 0;

  return {
    attended,
    total,
    absent,
    late,
    excused,
    percentage,
    classesNeededFor75,
    maxMissableWhileAt75,
    isBelowThreshold,
    isNearThreshold,
    needsAttention: isBelowThreshold || isNearThreshold
  };
}

export function calculatePerSubjectAttendance(subjects) {
  return subjects.map(subject => {
    const stats = calculateAttendanceStats({
      attended: subject.attended,
      total: subject.total,
      absent: subject.absent || 0,
      late: subject.late || 0,
      excused: subject.excused || 0
    });

    let warning = 'success';
    if (stats.percentage < 75) warning = 'danger';
    else if (stats.percentage < 85) warning = 'warning';

    return {
      ...subject,
      ...stats,
      warning
    };
  });
}
/**
 * Attendance Calculation Module
 *
 * Formula: attendance % = (present + late) / total_sessions × 100
 *
 * Classes needed to reach 75%:
 *   x = ceil(3 × total - 4 × attended), when positive
 *   Example: 15/25 (60%) → ceil(75 - 60) = 15 classes needed
 *
 * Max classes that can be missed while staying at 75%:
 *   m = floor((4 × attended - 3 × total) / 3), when positive
 */

/**
 * Calculate attendance percentage
 * @param {number} attended - Number of classes attended (present + late)
 * @param {number} total - Total classes held
 * @returns {number} Attendance percentage (0-100)
 */
function calculateAttendancePercentage(attended, total) {
  if (total === 0) return 100; // No classes held means 100% (vacation)
  return (attended / total) * 100;
}

/**
 * Calculate how many additional classes are needed to reach 75%
 * @param {number} attended - Number of classes attended
 * @param {number} total - Total classes held
 * @returns {number} Classes needed (0 if already at or above 75%)
 */
function classesNeededToReach75(attended, total) {
  if (total === 0) {
    return attended === 0 ? 0 : 0; // Edge case: no classes yet
  }

  const percentage = attended / total;

  if (percentage >= 0.75) {
    return 0; // Already at or above 75%
  }

  // x = ceil(3 × total - 4 × attended)
  const needed = Math.ceil(3 * total - 4 * attended);
  return needed > 0 ? needed : 0;
}

/**
 * Calculate how many classes can still be missed while staying at 75%
 * @param {number} attended - Number of classes attended
 * @param {number} total - Total classes held
 * @returns {number} Max classes that can be missed (0 if already below 75%)
 */
function maxMissableClassesAt75(attended, total) {
  if (total === 0) return 0;

  const percentage = attended / total;

  if (percentage < 0.75) {
    return 0; // Already below threshold
  }

  // m = floor((4 × attended - 3 × total) / 3)
  const missable = Math.floor((4 * attended - 3 * total) / 3);
  return missable > 0 ? missable : 0;
}

/**
 * Calculate attendance metrics for a student
 * @param {Object} stats - { attended: number, total: number, absent: number, late: number, excused: number }
 * @returns {Object} Complete attendance metrics
 */
function calculateAttendanceStats(stats) {
  const { attended, total, absent = 0, late = 0, excused = 0 } = stats;

  const percentage = calculateAttendancePercentage(attended, total);
  const needed = classesNeededToReach75(attended, total);
  const canMiss = maxMissableClassesAt75(attended, total);

  const isBelowThreshold = percentage < 75;
  const isNearThreshold = percentage >= 65 && percentage < 75;

  return {
    attended,
    total,
    absent,
    late,
    excused,
    percentage: Math.round(percentage * 100) / 100, // Round to 2 decimals
    classesNeededFor75: isBelowThreshold ? needed : 0,
    maxMissableWhileAt75: isBelowThreshold ? 0 : canMiss,
    isBelowThreshold,
    isNearThreshold,
    needsAttention: isBelowThreshold || isNearThreshold
  };
}

/**
 * Calculate attendance percentage per subject
 * @param {Array} subjectStats - Array of { subjectId, attended, total, name }
 * @returns {Array} Array with percentages and warnings
 */
function calculatePerSubjectAttendance(subjectStats) {
  return subjectStats.map(stat => {
    const stats = calculateAttendanceStats({ attended: stat.attended, total: stat.total });
    return {
      ...stat,
      ...stats,
      warning: stats.isBelowThreshold ? 'danger' : stats.isNearThreshold ? 'warning' : 'success'
    };
  });
}

module.exports = {
  calculateAttendancePercentage,
  classesNeededToReach75,
  maxMissableClassesAt75,
  calculateAttendanceStats,
  calculatePerSubjectAttendance
};
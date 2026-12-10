const {
  calculateAttendancePercentage,
  classesNeededToReach75,
  maxMissableClassesAt75,
  calculateAttendanceStats,
  calculatePerSubjectAttendance
} = require('../utils/attendanceCalculator');

describe('Attendance Calculator', () => {
  describe('calculateAttendancePercentage', () => {
    test('should return 100% when total is 0 (no classes held)', () => {
      expect(calculateAttendancePercentage(0, 0)).toBe(100);
      expect(calculateAttendancePercentage(5, 0)).toBe(100);
    });

    test('should return 100% when all classes attended', () => {
      expect(calculateAttendancePercentage(10, 10)).toBe(100);
      expect(calculateAttendancePercentage(25, 25)).toBe(100);
    });

    test('should return 0% when no classes attended', () => {
      expect(calculateAttendancePercentage(0, 10)).toBe(0);
      expect(calculateAttendancePercentage(0, 25)).toBe(0);
    });

    test('should return correct percentage for partial attendance', () => {
      expect(calculateAttendancePercentage(15, 20)).toBe(75);
      expect(calculateAttendancePercentage(18, 24)).toBe(75);
      expect(calculateAttendancePercentage(15, 25)).toBe(60);
      expect(calculateAttendancePercentage(20, 25)).toBe(80);
      expect(calculateAttendancePercentage(1, 3)).toBeCloseTo(33.33, 2);
    });

    test('should handle decimal results correctly', () => {
      expect(calculateAttendancePercentage(2, 3)).toBeCloseTo(66.67, 2);
      expect(calculateAttendancePercentage(3, 4)).toBe(75);
    });
  });

  describe('classesNeededToReach75', () => {
    test('should return 0 when already at or above 75%', () => {
      expect(classesNeededToReach75(15, 20)).toBe(0); // 75%
      expect(classesNeededToReach75(18, 24)).toBe(0); // 75%
      expect(classesNeededToReach75(20, 25)).toBe(0); // 80%
      expect(classesNeededToReach75(10, 10)).toBe(0); // 100%
    });

    test('should return correct classes needed when below 75%', () => {
      // Example from spec: attended 15 of 25 (60%) → ceil(3×25 - 4×15) = ceil(75 - 60) = 15
      expect(classesNeededToReach75(15, 25)).toBe(15);

      // 0 out of 10 → ceil(30 - 0) = 30
      expect(classesNeededToReach75(0, 10)).toBe(30);

      // 5 out of 10 → ceil(30 - 20) = 10
      expect(classesNeededToReach75(5, 10)).toBe(10);

      // 1 out of 3 (33.33%) → ceil(9 - 4) = 5
      expect(classesNeededToReach75(1, 3)).toBe(5);

      // 2 out of 3 (66.67%) → ceil(9 - 8) = 1
      expect(classesNeededToReach75(2, 3)).toBe(1);

      // 14 out of 20 (70%) → ceil(60 - 56) = 4
      expect(classesNeededToReach75(14, 20)).toBe(4);
    });

    test('should handle edge case of 0 total classes', () => {
      expect(classesNeededToReach75(0, 0)).toBe(0);
    });
  });

  describe('maxMissableClassesAt75', () => {
    test('should return 0 when below 75%', () => {
      expect(maxMissableClassesAt75(15, 25)).toBe(0); // 60%
      expect(maxMissableClassesAt75(0, 10)).toBe(0); // 0%
    });

    test('should return correct missable classes when at or above 75%', () => {
      // 15 out of 20 (75%) → floor((4*15 - 3*20)/3) = floor((60-60)/3) = 0
      expect(maxMissableClassesAt75(15, 20)).toBe(0);

      // 16 out of 20 (80%) → floor((64-60)/3) = floor(4/3) = 1
      expect(maxMissableClassesAt75(16, 20)).toBe(1);

      // 18 out of 20 (90%) → floor((72-60)/3) = floor(12/3) = 4
      expect(maxMissableClassesAt75(18, 20)).toBe(4);

      // 10 out of 10 (100%) → floor((40-30)/3) = floor(10/3) = 3
      expect(maxMissableClassesAt75(10, 10)).toBe(3);

      // 20 out of 25 (80%) → floor((80-75)/3) = floor(5/3) = 1
      expect(maxMissableClassesAt75(20, 25)).toBe(1);
    });

    test('should handle edge case of 0 total classes', () => {
      expect(maxMissableClassesAt75(0, 0)).toBe(0);
    });
  });

  describe('calculateAttendanceStats', () => {
    test('should return complete stats object for below threshold', () => {
      const result = calculateAttendanceStats({ attended: 15, total: 25 });
      expect(result).toEqual({
        attended: 15,
        total: 25,
        absent: 0,
        late: 0,
        excused: 0,
        percentage: 60,
        classesNeededFor75: 15,
        maxMissableWhileAt75: 0,
        isBelowThreshold: true,
        isNearThreshold: false, // 60% is below 65% (near threshold range)
        needsAttention: true
      });
    });

    test('should return complete stats object for at threshold', () => {
      const result = calculateAttendanceStats({ attended: 15, total: 20 });
      expect(result).toEqual({
        attended: 15,
        total: 20,
        absent: 0,
        late: 0,
        excused: 0,
        percentage: 75,
        classesNeededFor75: 0,
        maxMissableWhileAt75: 0,
        isBelowThreshold: false,
        isNearThreshold: false,
        needsAttention: false
      });
    });

    test('should return complete stats object for above threshold', () => {
      const result = calculateAttendanceStats({ attended: 20, total: 25 });
      expect(result).toEqual({
        attended: 20,
        total: 25,
        absent: 0,
        late: 0,
        excused: 0,
        percentage: 80,
        classesNeededFor75: 0,
        maxMissableWhileAt75: 1,
        isBelowThreshold: false,
        isNearThreshold: false,
        needsAttention: false
      });
    });

    test('should include absent, late, excused counts', () => {
      const result = calculateAttendanceStats({
        attended: 15,
        total: 25,
        absent: 5,
        late: 3,
        excused: 2
      });
      expect(result.absent).toBe(5);
      expect(result.late).toBe(3);
      expect(result.excused).toBe(2);
    });

    test('should handle zero total classes', () => {
      const result = calculateAttendanceStats({ attended: 0, total: 0 });
      expect(result.percentage).toBe(100);
      expect(result.classesNeededFor75).toBe(0);
    });
  });

  describe('calculatePerSubjectAttendance', () => {
    test('should calculate per-subject stats with warnings', () => {
      const subjects = [
        { subjectId: '1', name: 'Math', attended: 15, total: 25 },
        { subjectId: '2', name: 'Physics', attended: 18, total: 20 },
        { subjectId: '3', name: 'Chemistry', attended: 10, total: 10 }
      ];

      const results = calculatePerSubjectAttendance(subjects);

      expect(results).toHaveLength(3);
      expect(results[0].percentage).toBe(60);
      expect(results[0].warning).toBe('danger');
      expect(results[1].percentage).toBe(90);
      expect(results[1].warning).toBe('success');
      expect(results[2].percentage).toBe(100);
      expect(results[2].warning).toBe('success');
    });
  });

  describe('Edge cases from spec', () => {
    test('0 classes held - should show 100%', () => {
      expect(calculateAttendancePercentage(0, 0)).toBe(100);
    });

    test('exactly 75% - 15/20', () => {
      expect(calculateAttendancePercentage(15, 20)).toBe(75);
      expect(classesNeededToReach75(15, 20)).toBe(0);
      expect(maxMissableClassesAt75(15, 20)).toBe(0);
    });

    test('100% attendance - 10/10', () => {
      expect(calculateAttendancePercentage(10, 10)).toBe(100);
      expect(maxMissableClassesAt75(10, 10)).toBe(3);
    });
  });
});
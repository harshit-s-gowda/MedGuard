const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 12);
  const admin = await prisma.user.upsert({
    where: { collegeId: 'admin' },
    update: {},
    create: {
      collegeId: 'admin',
      name: 'Admin User',
      passwordHash: adminPassword,
      role: 'ADMIN'
    }
  });
  console.log('✅ Created admin:', admin.collegeId);

  // Create teacher user
  const teacherPassword = await bcrypt.hash('teacher123', 12);
  const teacher = await prisma.user.upsert({
    where: { collegeId: 'teacher' },
    update: {},
    create: {
      collegeId: 'teacher',
      name: 'Teacher User',
      passwordHash: teacherPassword,
      role: 'TEACHER'
    }
  });
  console.log('✅ Created teacher:', teacher.collegeId);

  // Create class
  const cls = await prisma.class.upsert({
    where: { id: 'class-1' },
    update: {},
    create: {
      id: 'class-1',
      name: 'CS 101 - Computer Science',
      academicYear: '2024-2025'
    }
  });
  console.log('✅ Created class:', cls.name);

  // Assign teacher to class (optional - teacher can be separate)
  // We'll just create subjects with the class

  // Create subjects
  const subjects = await Promise.all([
    prisma.subject.upsert({
      where: { id: 'subj-1' },
      update: {},
      create: { id: 'subj-1', name: 'Data Structures', code: 'CS101', classId: cls.id }
    }),
    prisma.subject.upsert({
      where: { id: 'subj-2' },
      update: {},
      create: { id: 'subj-2', name: 'Algorithms', code: 'CS102', classId: cls.id }
    }),
    prisma.subject.upsert({
      where: { id: 'subj-3' },
      update: {},
      create: { id: 'subj-3', name: 'Database Systems', code: 'CS103', classId: cls.id }
    })
  ]);
  console.log('✅ Created subjects:', subjects.map(s => s.name).join(', '));

  // Create students
  const studentPassword = await bcrypt.hash('student123', 12);
  const students = await Promise.all([
    prisma.user.upsert({
      where: { collegeId: '2024001' },
      update: {},
      create: {
        collegeId: '2024001',
        name: 'Alice Johnson',
        passwordHash: studentPassword,
        role: 'STUDENT',
        classId: cls.id
      }
    }),
    prisma.user.upsert({
      where: { collegeId: '2024002' },
      update: {},
      create: {
        collegeId: '2024002',
        name: 'Bob Smith',
        passwordHash: studentPassword,
        role: 'STUDENT',
        classId: cls.id
      }
    }),
    prisma.user.upsert({
      where: { collegeId: '2024003' },
      update: {},
      create: {
        collegeId: '2024003',
        name: 'Charlie Brown',
        passwordHash: studentPassword,
        role: 'STUDENT',
        classId: cls.id
      }
    }),
    prisma.user.upsert({
      where: { collegeId: '2024004' },
      update: {},
      create: {
        collegeId: '2024004',
        name: 'Diana Prince',
        passwordHash: studentPassword,
        role: 'STUDENT',
        classId: cls.id
      }
    }),
    prisma.user.upsert({
      where: { collegeId: '2024005' },
      update: {},
      create: {
        collegeId: '2024005',
        name: 'Eve Wilson',
        passwordHash: studentPassword,
        role: 'STUDENT',
        classId: cls.id
      }
    })
  ]);
  console.log('✅ Created students:', students.length);

  // Create some sessions
  const sessions = await Promise.all([
    prisma.session.upsert({
      where: { id: 'session-1' },
      update: {},
      create: {
        id: 'session-1',
        subjectId: 'subj-1',
        classId: cls.id,
        date: new Date('2024-01-15'),
        topic: 'Introduction to Arrays'
      }
    }),
    prisma.session.upsert({
      where: { id: 'session-2' },
      update: {},
      create: {
        id: 'session-2',
        subjectId: 'subj-1',
        classId: cls.id,
        date: new Date('2024-01-17'),
        topic: 'Linked Lists'
      }
    }),
    prisma.session.upsert({
      where: { id: 'session-3' },
      update: {},
      create: {
        id: 'session-3',
        subjectId: 'subj-1',
        classId: cls.id,
        date: new Date('2024-01-22'),
        topic: 'Stacks and Queues'
      }
    }),
    prisma.session.upsert({
      where: { id: 'session-4' },
      update: {},
      create: {
        id: 'session-4',
        subjectId: 'subj-2',
        classId: cls.id,
        date: new Date('2024-01-16'),
        topic: 'Big O Notation'
      }
    }),
    prisma.session.upsert({
      where: { id: 'session-5' },
      update: {},
      create: {
        id: 'session-5',
        subjectId: 'subj-2',
        classId: cls.id,
        date: new Date('2024-01-18'),
        topic: 'Sorting Algorithms'
      }
    }),
    prisma.session.upsert({
      where: { id: 'session-6' },
      update: {},
      create: {
        id: 'session-6',
        subjectId: 'subj-3',
        classId: cls.id,
        date: new Date('2024-01-19'),
        topic: 'SQL Basics'
      }
    })
  ]);
  console.log('✅ Created sessions:', sessions.length);

  // Create attendance records (Alice: 3/3 in DS, 2/2 in Algo, 1/1 in DB = 6/6 = 100%)
  // Bob: 2/3 in DS, 1/2 in Algo, 1/1 in DB = 4/6 = 66.67%
  // Charlie: 1/3 in DS, 0/2 in Algo, 1/1 in DB = 2/6 = 33.33%
  // Diana: 3/3 in DS, 2/2 in Algo, 0/1 in DB = 5/6 = 83.33%
  // Eve: 0/3 in DS, 0/2 in Algo, 0/1 in DB = 0/6 = 0%

  const attendanceRecords = [
    // Data Structures sessions
    { studentId: students[0].id, sessionId: 'session-1', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-1', status: 'PRESENT' }, // Bob
    { studentId: students[2].id, sessionId: 'session-1', status: 'PRESENT' }, // Charlie
    { studentId: students[3].id, sessionId: 'session-1', status: 'PRESENT' }, // Diana
    { studentId: students[4].id, sessionId: 'session-1', status: 'ABSENT' },  // Eve

    { studentId: students[0].id, sessionId: 'session-2', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-2', status: 'ABSENT' },  // Bob
    { studentId: students[2].id, sessionId: 'session-2', status: 'ABSENT' },  // Charlie
    { studentId: students[3].id, sessionId: 'session-2', status: 'PRESENT' }, // Diana
    { studentId: students[4].id, sessionId: 'session-2', status: 'ABSENT' },  // Eve

    { studentId: students[0].id, sessionId: 'session-3', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-3', status: 'PRESENT' }, // Bob
    { studentId: students[2].id, sessionId: 'session-3', status: 'ABSENT' },  // Charlie
    { studentId: students[3].id, sessionId: 'session-3', status: 'PRESENT' }, // Diana
    { studentId: students[4].id, sessionId: 'session-3', status: 'ABSENT' },  // Eve

    // Algorithms sessions
    { studentId: students[0].id, sessionId: 'session-4', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-4', status: 'PRESENT' }, // Bob
    { studentId: students[2].id, sessionId: 'session-4', status: 'ABSENT' },  // Charlie
    { studentId: students[3].id, sessionId: 'session-4', status: 'PRESENT' }, // Diana
    { studentId: students[4].id, sessionId: 'session-4', status: 'ABSENT' },  // Eve

    { studentId: students[0].id, sessionId: 'session-5', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-5', status: 'ABSENT' },  // Bob
    { studentId: students[2].id, sessionId: 'session-5', status: 'ABSENT' },  // Charlie
    { studentId: students[3].id, sessionId: 'session-5', status: 'PRESENT' }, // Diana
    { studentId: students[4].id, sessionId: 'session-5', status: 'ABSENT' },  // Eve

    // Database Systems
    { studentId: students[0].id, sessionId: 'session-6', status: 'PRESENT' }, // Alice
    { studentId: students[1].id, sessionId: 'session-6', status: 'PRESENT' }, // Bob
    { studentId: students[2].id, sessionId: 'session-6', status: 'PRESENT' }, // Charlie
    { studentId: students[3].id, sessionId: 'session-6', status: 'ABSENT' },  // Diana
    { studentId: students[4].id, sessionId: 'session-6', status: 'ABSENT' }   // Eve
  ];

  for (const record of attendanceRecords) {
    await prisma.attendance.upsert({
      where: {
        studentId_sessionId: {
          studentId: record.studentId,
          sessionId: record.sessionId
        }
      },
      update: { status: record.status },
      create: {
        studentId: record.studentId,
        sessionId: record.sessionId,
        status: record.status,
        markedById: admin.id
      }
    });
  }
  console.log('✅ Created attendance records:', attendanceRecords.length);

  // Create audit log entry
  await prisma.auditLog.create({
    data: {
      action: 'SYSTEM_INITIALIZED',
      userId: admin.id,
      userName: admin.name,
      details: 'Database seeded with demo data'
    }
  });

  console.log('\n🎉 Seeding completed!');
  console.log('\n📋 Demo Credentials:');
  console.log('  Admin:    collegeId=admin,     password=admin123');
  console.log('  Teacher:  collegeId=teacher,   password=teacher123');
  console.log('  Students: collegeId=2024001-5, password=student123');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
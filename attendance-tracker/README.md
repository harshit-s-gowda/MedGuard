# Attendance Tracker - Student Attendance Management System

A complete student attendance tracking application built with React (frontend) and Node.js/Express (backend).

## Demo Credentials

- **Admin**: `admin` / `admin123`
- **Teacher**: `teacher` / `teacher123`
- **Students**: `2024001` - `2024005` with password `password123`

## Deployment Status

The application is ready for deployment. The following deployment options are configured:

### Frontend: GitHub Pages
- Built successfully with `npm run build`
- Deploy using: `npm run deploy` (requires gh-pages package)

### Backend: Render
- GitHub Actions workflow configured in `.github/workflows/deploy-backend.yml`
- Requires setting up Render service and adding secrets:
  - `RENDER_API_KEY`
  - `RENDER_SERVICE_ID`
  - `JWT_SECRET` (min 32 characters)
  - `DATABASE_URL`

## Local Development

### Frontend
```bash
cd attendance-tracker/frontend
npm install
npm run dev
```
Frontend runs on: http://localhost:3000

### Backend
```bash
cd attendance-tracker/backend
npm install
# Set up .env file (see backend/.env.example)
npm run dev
```
Backend runs on: http://localhost:5000

## Environment Variables

### Backend (.env)
```
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-super-secret-jwt-key-change-in-production-min-32-chars"
JWT_EXPIRES_IN="7d"
PORT=5000
NODE_ENV=development
FRONTEND_URL="http://localhost:3000"
BCRYPT_ROUNDS=12
```

### Frontend (.env or .env.production)
```
VITE_API_URL=http://localhost:5000
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration (admin only)
- `GET /api/auth/me` - Get current user

### Attendance
- `GET /api/attendance/my-attendance` - Get logged-in user's attendance
- `GET /api/attendance/student/:id` - Get specific student's attendance (teacher/admin)
- `GET /api/attendance/sessions/:classId` - Get all sessions for a class

### Admin
- `GET /api/admin/students` - Get all students
- `GET /api/admin/classes` - Get all classes
- `GET /api/admin/subjects` - Get all subjects
- `GET /api/admin/notifications` - Get notifications
- `GET /api/admin/audit-logs` - Get audit logs

## Project Structure

```
attendance-tracker/
├── backend/           # Node.js/Express API server
│   ├── src/
│   │   ├── index.js          # Server entry point
│   │   ├── middleware/       # Auth & other middleware
│   │   ├── models/           # Database models (Prisma)
│   │   ├── routes/           # API routes
│   │   └── utils/            # Utility functions
│   ├── prisma/               # Database schema and migrations
│   └── package.json
└── frontend/            # React application
    ├── src/
    │   ├── components/       # Reusable components
    │   ├── context/          # React Context providers
    │   ├── pages/            # Page components
    │   ├── utils/            # Utility functions
    │   ├── main.jsx          # Entry point
    │   └── App.jsx           # App configuration
    ├── public/
    └── package.json
```

## Features

- Role-based authentication (Admin, Teacher, Student)
- Attendance tracking and reporting
- Live attendance percentage calculation
- Email notifications for low attendance
- Data visualization with Chart.js
- Responsive design

## License

MIT License
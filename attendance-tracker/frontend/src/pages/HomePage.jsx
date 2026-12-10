import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  // Redirect based on role
  const roleMap = {
    STUDENT: '/student',
    TEACHER: '/teacher',
    ADMIN: '/admin'
  };

  const target = roleMap[user.role];
  if (target) {
    navigate(target, { replace: true });
  }

  return null;
}
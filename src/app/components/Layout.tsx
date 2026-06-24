import { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { Navigation } from './Navigation';
import { getCurrentUser } from '../lib/storage';

export function Layout() {
  const navigate = useNavigate();

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      navigate('/login');
    }
  }, [navigate]);

  const user = getCurrentUser();
  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      <Outlet />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { Home, Users, Building2, Briefcase, Calendar, LogOut, Sun, Moon } from 'lucide-react';
import { usersApi } from '../api/users';

const Layout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [currentUser, setCurrentUser] = useState<{ id: string; name?: string; email: string } | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await usersApi.getCurrentUser();
        if (res.data.data) {
          setCurrentUser(res.data.data);
        } else {
          navigate('/login', { replace: true });
        }
      } catch (err) {
        navigate('/login', { replace: true });
      }
    };
    checkAuth();
  }, [navigate]);

  const navigation = [
    { name: 'Dashboard', href: '/', icon: Home },
    { name: 'Contacts', href: '/contacts', icon: Users },
    { name: 'Users', href: '/users', icon: Users },
    { name: 'Companies', href: '/companies', icon: Building2 },
    { name: 'Deals', href: '/deals', icon: Briefcase },
    { name: 'Activities', href: '/activities', icon: Calendar },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('accessToken');
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-gray-100 dark:bg-gray-900 transition-colors">
      <aside className="w-64 bg-white dark:bg-gray-800 shadow-lg transition-colors flex flex-col">
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-800 dark:text-white">CRM System</h1>
            <button
            onClick={toggleTheme}
            className="inline-flex items-center justify-center h-8 w-8 p-0 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:outline-none focus:ring-0"
            aria-label="Toggle theme"
          >
            {theme === 'light' ? (
              <span className="p-1 rounded-md bg-gray-100 text-gray-800 inline-flex items-center justify-center">
                <Moon className="w-4 h-4" />
              </span>
            ) : (
              <span className="p-1 rounded-md bg-gray-700 text-white inline-flex items-center justify-center">
                <Sun className="w-4 h-4" />
              </span>
            )}
            </button>
          </div>

          {currentUser && (
            <div className="mt-3 flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-sm font-medium text-gray-800 dark:text-white">
                {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : currentUser.email.charAt(0).toUpperCase()}
              </div>
              <div className="text-sm">
                <div className="font-medium text-gray-800 dark:text-white">{currentUser.name || currentUser.email}</div>
                <div className="text-xs text-gray-500 dark:text-gray-400">{currentUser.email}</div>
              </div>
            </div>
          )}
        </div>
        <nav className="p-4 flex-1">
          <ul className="space-y-2">
            {navigation.map((item) => (
              <li key={item.name}>
                <Link
                  to={item.href}
                  className={`flex items-center px-4 py-3 rounded-lg transition-colors ${
                    isActive(item.href)
                      ? 'bg-blue-500 text-white'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  <span className="text-xl mr-3 flex items-center">
                    {(() => {
                      const Icon = item.icon as any;
                      return <Icon className="w-5 h-5" />;
                    })()}
                  </span>
                  <span className="font-medium">{item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={handleLogout}
            className="w-full flex items-center px-4 py-3 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <span className="text-xl mr-3 flex items-center"><LogOut className="w-5 h-5" /></span>
            <span className="font-medium">Logout</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default Layout;

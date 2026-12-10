import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  LogOut,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems: NavItem[] = [];
  if (user?.role === 'SUPER_ADMIN') {
    navItems.push({
      to: '/super-admin',
      label: 'Restaurants',
      icon: <ShieldCheck className="h-4 w-4" />,
    });
  } else if (user?.role === 'RESTRO_ADMIN') {
    navItems.push(
      { to: '/restro', label: 'Live Orders & Billing', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/restro/analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
      { to: '/restro/menu', label: 'Menu & Availability', icon: <UtensilsCrossed className="h-4 w-4" /> },
      { to: '/restro/tables', label: 'Tables & QR Codes', icon: <QrCode className="h-4 w-4" /> },
      { to: '/restro/staff', label: 'Kitchen & Waiters', icon: <Users className="h-4 w-4" /> },
      { to: '/restro/settings', label: 'Payment QR & Settings', icon: <Settings className="h-4 w-4" /> },
      { to: '/kitchen', label: 'Kitchen View', icon: <ChefHat className="h-4 w-4" /> }
    );
  } else if (user?.role === 'KITCHEN') {
    navItems.push({
      to: '/kitchen',
      label: 'Kitchen KOT Board',
      icon: <ChefHat className="h-4 w-4" />,
    });
  } else if (user?.role === 'WAITER') {
    navItems.push({
      to: '/waiter',
      label: 'Waiter Service Queue',
      icon: <UtensilsCrossed className="h-4 w-4" />,
    });
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 font-bold text-white">
              R
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-slate-900">
                  {user?.restaurant?.name || 'RestroQR Platform'}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  {user?.role.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-500">{user?.name} ({user?.email})</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        {navItems.length > 1 && (
          <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 sm:px-6">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-orange-50 text-orange-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="no-print mb-6">
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}

import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BellRing,
  ChefHat,
  ClipboardList,
  LogOut,
  Menu,
  MessageCircle,
  PlusCircle,
  QrCode,
  Settings,
  ShieldCheck,
  Users,
  UtensilsCrossed,
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: NavItem[] = [];
  if (user?.role === 'SUPER_ADMIN') {
    navItems.push(
      {
        to: '/super-admin',
        label: 'Restaurants',
        icon: <ShieldCheck className="h-4 w-4" />,
      },
      {
        to: '/super-admin/create',
        label: 'Create Restaurant',
        icon: <PlusCircle className="h-4 w-4" />,
      }
    );
  } else if (user?.role === 'RESTRO_ADMIN') {
    navItems.push(
      { to: '/restro', label: 'Live Orders & Billing', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/restro/menu', label: 'Menu & Availability', icon: <UtensilsCrossed className="h-4 w-4" /> },
      { to: '/restro/menu/create', label: 'Create Menu', icon: <PlusCircle className="h-4 w-4" /> },
      { to: '/restro/tables', label: 'Tables & QR Codes', icon: <QrCode className="h-4 w-4" /> },
      { to: '/restro/staff', label: 'Kitchen & Waiters', icon: <Users className="h-4 w-4" /> },
      { to: '/restro/whatsapp', label: 'WhatsApp', icon: <MessageCircle className="h-4 w-4" /> },
      { to: '/restro/settings', label: 'Payment QR & Settings', icon: <Settings className="h-4 w-4" /> },
      { to: '/kitchen', label: 'Kitchen View', icon: <ChefHat className="h-4 w-4" /> },
      { to: '/waiter', label: 'Waiter View', icon: <BellRing className="h-4 w-4" /> }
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

  const homePath =
    user?.role === 'SUPER_ADMIN'
      ? '/super-admin'
      : user?.role === 'RESTRO_ADMIN'
        ? '/restro'
        : user?.role === 'KITCHEN'
          ? '/kitchen'
          : user?.role === 'WAITER'
            ? '/waiter'
            : '/';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNavLinks = (onSelect?: () => void) => (
    <div className="space-y-1">
      {navItems.map((item) => {
        const active = location.pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onSelect}
            className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
              active
                ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-sm shadow-orange-600/25'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className={active ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'}>
              {item.icon}
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-stone-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex min-h-0 flex-1 flex-col">
          <Link
            to={homePath}
            className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-5 transition hover:bg-slate-50/80"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-600 to-amber-500 text-white shadow-md shadow-orange-600/20">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">
                {user?.restaurant?.name || 'RestroQR'}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-600">
                {user?.role.replace('_', ' ')}
              </div>
            </div>
          </Link>

          <nav className="flex-1 overflow-y-auto p-3">{renderNavLinks()}</nav>
        </div>

        <div className="shrink-0 border-t border-slate-100 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-slate-900">{user?.name}</div>
              <div className="truncate text-[11px] text-slate-500">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link
              to={homePath}
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-w-0 items-center gap-2.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-600 to-amber-500 text-white shadow-sm">
                <UtensilsCrossed className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-slate-900">
                  {user?.restaurant?.name || 'RestroQR'}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                  {user?.role.replace('_', ' ')}
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-2">
              <button
                onClick={handleLogout}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
              {navItems.length > 1 && (
                <button
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
                >
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              )}
            </div>
          </div>

          {mobileMenuOpen && navItems.length > 1 && (
            <div className="border-t border-slate-100 bg-white px-4 py-3">
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </div>
          )}
        </header>

        {/* Page Header + Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="no-print mb-6 border-b border-slate-200/70 pb-5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

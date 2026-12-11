import {
  Activity,
  BarChart3,
  Bell,
  CalendarCheck,
  FileHeart,
  HeartPulse,
  History,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  Pill,
  PlusCircle,
  UserCircle,
  X,
} from 'lucide-react';
import type { NavSection, User } from '../types.ts';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onLogout: () => void;
  user: User;
  dueCount: number;
  lowStockCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'medicines', label: 'My Medicines', icon: Pill },
  { id: 'add-medicine', label: 'Add Medicine', icon: PlusCircle },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'tracker', label: 'Daily Tracker', icon: CalendarCheck },
  { id: 'history', label: 'Medicine History', icon: History },
  { id: 'refills', label: 'Refill Tracker', icon: PackageCheck },
  { id: 'health-records', label: 'Health Records', icon: FileHeart },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: UserCircle },
];

export function Sidebar({
  activeSection,
  onNavigate,
  onLogout,
  user,
  dueCount,
  lowStockCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 w-64">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <HeartPulse className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">MedCare</span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const badgeCount =
            item.id === 'reminders' ? dueCount : item.id === 'refills' ? lowStockCount : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badgeCount > 0 && (
                <span className="text-xs font-mono tabular-nums font-semibold text-blue-700">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-2 shrink-0">
        <div className="px-3 py-2 rounded-lg bg-indigo-50/70">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-950 truncate">
            <Activity className="h-3.5 w-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="truncate">{user.fullName}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 truncate">{user.email}</p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}

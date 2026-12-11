/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, HeartPulse, Menu } from 'lucide-react';
import { AuthView } from './components/AuthView.tsx';
import { DailyTrackerView } from './components/DailyTrackerView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { HealthRecordsView } from './components/HealthRecordsView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { MedicineFormView } from './components/MedicineFormView.tsx';
import { MedicinesView } from './components/MedicinesView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { RefillTrackerView } from './components/RefillTrackerView.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { apiRequest, setAuthToken } from './lib/api.ts';
import type {
  DashboardData,
  DoseRecord,
  DoseStatus,
  LocalDateTimeInfo,
  Medicine,
  NavSection,
  User,
} from './types.ts';

interface RemindersResponse {
  localDateTime: LocalDateTimeInfo;
  dueNow: DoseRecord[];
  upcomingToday: DoseRecord[];
  missedRecent: DoseRecord[];
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicinesLoading, setMedicinesLoading] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);

  const [remindersData, setRemindersData] = useState<RemindersResponse | null>(null);
  const [remindersLoading, setRemindersLoading] = useState(false);

  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [starterLoading, setStarterLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [browserNotifEnabled, setBrowserNotifEnabled] = useState<boolean>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const notifiedDoseIdsRef = useRef<Set<number>>(new Set());

  const fetchDashboardAndReminders = useCallback(async () => {
    try {
      const [dash, rem] = await Promise.all([
        apiRequest<DashboardData>('/dashboard'),
        apiRequest<RemindersResponse>('/reminders'),
      ]);
      setDashboardData(dash);
      setRemindersData(rem);

      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        rem.dueNow.length > 0
      ) {
        for (const dose of rem.dueNow) {
          if (!notifiedDoseIdsRef.current.has(dose.id)) {
            notifiedDoseIdsRef.current.add(dose.id);
            try {
              new Notification('MedCare Reminder', {
                body: `It's time to take your ${dose.medicineName} – ${dose.dosageLabel} ${dose.instructions.toLowerCase()}.`,
              });
            } catch {
              // Ignore browser notification errors in restricted frames
            }
          }
        }
      }
    } catch (err: any) {
      if (err?.status === 401) {
        setUser(null);
        setAuthToken(null);
      }
    }
  }, []);

  const fetchMedicines = useCallback(async () => {
    setMedicinesLoading(true);
    try {
      const res = await apiRequest<{ medicines: Medicine[] }>('/medicines');
      setMedicines(res.medicines);
    } catch (err: any) {
      if (err?.status === 401) {
        setUser(null);
      }
    } finally {
      setMedicinesLoading(false);
    }
  }, []);

  const refreshCore = useCallback(async () => {
    setDashboardLoading(true);
    setRemindersLoading(true);
    await Promise.all([fetchDashboardAndReminders(), fetchMedicines()]);
    setDashboardLoading(false);
    setRemindersLoading(false);
  }, [fetchDashboardAndReminders, fetchMedicines]);

  // Restore session on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ user: User }>('/auth/me');
        if (active) {
          setUser(res.user);
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load data & poll every 30s for new scheduled reminders while authenticated
  useEffect(() => {
    if (!user) return;
    refreshCore();
    const timer = setInterval(() => {
      fetchDashboardAndReminders();
    }, 30_000);
    return () => clearInterval(timer);
  }, [user, refreshCore, fetchDashboardAndReminders]);

  async function handleLogout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setAuthToken(null);
    setUser(null);
    setDashboardData(null);
    setMedicines([]);
    setRemindersData(null);
    setActiveSection('dashboard');
  }

  async function handleDoseAction(doseId: number, status: DoseStatus) {
    setActionLoadingId(doseId);
    setGlobalError(null);
    try {
      await apiRequest(`/doses/${doseId}/status`, {
        method: 'POST',
        body: { status },
      });
      await refreshCore();
    } catch (err: any) {
      setGlobalError(err.message || 'Could not update dose status.');
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleLoadStarterRegimen() {
    setStarterLoading(true);
    setGlobalError(null);
    try {
      await apiRequest('/starter-regimen', { method: 'POST' });
      await refreshCore();
    } catch (err: any) {
      setGlobalError(err.message || 'Could not load starter regimen.');
    } finally {
      setStarterLoading(false);
    }
  }

  async function handleEnableBrowserNotif() {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setBrowserNotifEnabled(perm === 'granted');
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-600">
          <HeartPulse className="h-6 w-6 text-blue-600" aria-hidden="true" />
          <span className="font-display text-lg font-semibold">Loading MedCare...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setActiveSection('dashboard');
        }}
      />
    );
  }

  const todayDateStr =
    dashboardData?.localDateTime?.dateStr || new Date().toISOString().slice(0, 10);
  const dueCount = dashboardData?.dueReminders.length || 0;
  const lowStockCount = dashboardData?.lowStockAlerts.length || 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <Sidebar
        activeSection={activeSection}
        onNavigate={(section) => {
          if (section === 'add-medicine') {
            setEditingMedicine(null);
          }
          setActiveSection(section);
          setGlobalError(null);
        }}
        onLogout={handleLogout}
        user={user}
        dueCount={dueCount}
        lowStockCount={lowStockCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact mobile header */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-display text-lg font-bold text-slate-900">MedCare</span>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('reminders')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            <BellRing className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono tabular-nums">{dueCount} due</span>
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-6xl w-full mx-auto">
          {globalError && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {globalError}
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              user={user}
              data={dashboardData}
              loading={dashboardLoading}
              onNavigate={(sec) => {
                if (sec === 'add-medicine') setEditingMedicine(null);
                setActiveSection(sec);
              }}
              onDoseAction={handleDoseAction}
              onLoadStarterRegimen={handleLoadStarterRegimen}
              actionLoadingId={actionLoadingId}
              starterLoading={starterLoading}
            />
          )}

          {activeSection === 'medicines' && (
            <MedicinesView
              medicines={medicines}
              loading={medicinesLoading}
              onAddNew={() => {
                setEditingMedicine(null);
                setActiveSection('add-medicine');
              }}
              onEdit={(med) => {
                setEditingMedicine(med);
                setActiveSection('add-medicine');
              }}
              onRefresh={refreshCore}
            />
          )}

          {activeSection === 'add-medicine' && (
            <MedicineFormView
              editingMedicine={editingMedicine}
              defaultTodayDate={todayDateStr}
              onSaved={async () => {
                setEditingMedicine(null);
                await refreshCore();
                setActiveSection('medicines');
              }}
              onCancel={() => {
                setEditingMedicine(null);
                setActiveSection('medicines');
              }}
            />
          )}

          {activeSection === 'reminders' && (
            <RemindersView
              dueNow={remindersData?.dueNow || []}
              upcomingToday={remindersData?.upcomingToday || []}
              missedRecent={remindersData?.missedRecent || []}
              localDateTime={remindersData?.localDateTime || null}
              loading={remindersLoading}
              onDoseAction={handleDoseAction}
              actionLoadingId={actionLoadingId}
              browserNotifEnabled={browserNotifEnabled}
              onEnableBrowserNotif={handleEnableBrowserNotif}
            />
          )}

          {activeSection === 'tracker' && (
            <DailyTrackerView
              defaultDate={todayDateStr}
              onDoseUpdatedGlobal={refreshCore}
            />
          )}

          {activeSection === 'history' && <HistoryView />}

          {activeSection === 'refills' && (
            <RefillTrackerView onRefillCompleted={refreshCore} />
          )}

          {activeSection === 'health-records' && <HealthRecordsView />}

          {activeSection === 'reports' && <ReportsView />}

          {activeSection === 'profile' && (
            <ProfileView
              user={user}
              onUserUpdated={(updatedUser) => {
                setUser(updatedUser);
                refreshCore();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}

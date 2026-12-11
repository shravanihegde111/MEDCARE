import {
  AlertTriangle,
  BellRing,
  Check,
  Clock,
  PackageOpen,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDateShort, formatTime12h } from '../lib/api.ts';
import type { DashboardData, DoseStatus, NavSection, User } from '../types.ts';
import { StatusIndicator } from './StatusIndicator.tsx';

interface DashboardViewProps {
  user: User;
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onDoseAction: (doseId: number, status: DoseStatus) => Promise<void>;
  onLoadStarterRegimen: () => Promise<void>;
  actionLoadingId: number | null;
  starterLoading: boolean;
}

export function DashboardView({
  user,
  data,
  loading,
  onNavigate,
  onDoseAction,
  onLoadStarterRegimen,
  actionLoadingId,
  starterLoading,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-20 rounded-xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { stats, dueReminders, upcomingReminders, missedTodayList, lowStockAlerts, localDateTime } = data;
  const firstName = user.fullName.split(' ')[0] || user.fullName;

  return (
    <div className="space-y-8">
      {/* Header Welcome Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500 flex flex-wrap items-center gap-2">
            <span>{formatDateShort(localDateTime.dateStr)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatTime12h(localDateTime.timeStr)}</span>
            <span aria-hidden="true">·</span>
            <span>{localDateTime.timezone}</span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('add-medicine')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>
        </div>
      </div>

      {/* Empty Regimen Onboarding Banner (only when user has zero medicines) */}
      {stats.totalMedicines === 0 && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Start building your medication schedule
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Add your first prescription or supplement to begin receiving automated schedule reminders, daily tracking, and refill stock alerts. You can also load a sample 3-medicine regimen to explore how reminders work.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={starterLoading}
              onClick={onLoadStarterRegimen}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-300 bg-white px-4 py-2.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{starterLoading ? 'Loading...' : 'Load Sample Regimen'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add-medicine')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Medicine</span>
            </button>
          </div>
        </div>
      )}

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Active Medicines</p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {stats.activeMedicines}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats.scheduledToday} doses scheduled today
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Taken Today</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-700 tabular-nums">
            {stats.takenToday}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {stats.skippedToday} skipped · {stats.pendingToday} pending
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Pending &amp; Missed</p>
          <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
            {stats.pendingToday}
            <span className="text-lg font-medium text-slate-400 mx-1.5">/</span>
            <span className={stats.missedToday > 0 ? 'text-red-600' : 'text-slate-500'}>
              {stats.missedToday}
            </span>
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Pending today vs. missed after grace period
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Today&apos;s Adherence</p>
          <p className="mt-2 font-display text-3xl font-bold text-blue-700 tabular-nums">
            {stats.adherenceToday}%
          </p>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${Math.min(100, stats.adherenceToday)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Overall adherence: {stats.overallAdherence}%
          </p>
        </div>
      </div>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Active & Due Reminders + Missed Doses */}
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <BellRing className="h-5 w-5 text-blue-600" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Active Medicine Reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
              >
                View all reminders
              </button>
            </div>

            {dueReminders.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-700">No doses due right now</p>
                <p className="mt-1 text-xs text-slate-500">
                  Upcoming scheduled doses will appear here automatically at their scheduled time.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueReminders.map((dose) => (
                  <div
                    key={dose.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">
                        It&apos;s time to take your {dose.medicineName} – {dose.dosageLabel}{' '}
                        {dose.instructions.toLowerCase()}.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-medium text-slate-700">
                          {formatTime12h(dose.scheduledTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{dose.medicineType}</span>
                        <span aria-hidden="true">·</span>
                        <StatusIndicator status={dose.status} />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionLoadingId === dose.id}
                        onClick={() => onDoseAction(dose.id, 'TAKEN')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>TAKEN</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === dose.id}
                        onClick={() => onDoseAction(dose.id, 'SKIPPED')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>SKIPPED</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Missed Doses Today (recoverable) */}
          {missedTodayList.length > 0 && (
            <section className="rounded-xl border border-red-200 bg-red-50/40 p-6">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-red-100">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Missed Doses Today
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tracker')}
                  className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap"
                >
                  Open Daily Tracker
                </button>
              </div>
              <div className="divide-y divide-red-100">
                {missedTodayList.map((dose) => (
                  <div
                    key={dose.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {dose.medicineName} · {dose.dosageLabel}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        Scheduled {formatTime12h(dose.scheduledTime)} · {dose.instructions}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionLoadingId === dose.id}
                        onClick={() => onDoseAction(dose.id, 'TAKEN')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Mark Taken
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === dose.id}
                        onClick={() => onDoseAction(dose.id, 'SKIPPED')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        Mark Skipped
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Upcoming Schedule + Low-Stock Alerts */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="h-4.5 w-4.5 text-indigo-600" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Upcoming Today
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Full tracker
              </button>
            </div>

            {upcomingReminders.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">
                No remaining upcoming doses for today.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcomingReminders.slice(0, 5).map((dose) => (
                  <li key={dose.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{dose.medicineName}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {dose.dosageLabel} · {dose.instructions}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-indigo-700 shrink-0">
                      {formatTime12h(dose.scheduledTime)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <PackageOpen className="h-4.5 w-4.5 text-amber-600" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Low-Stock Alerts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('refills')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Refill tracker
              </button>
            </div>

            {lowStockAlerts.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">
                All active medicines are well stocked.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {lowStockAlerts.map((med) => (
                  <li key={med.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900 truncate">{med.name}</p>
                      <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 shrink-0">
                        {med.availableQuantity} {med.dosageUnit} left
                      </span>
                    </div>
                    <p className="text-xs text-amber-700">
                      Your medicine stock may run out soon. Consider refilling.
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

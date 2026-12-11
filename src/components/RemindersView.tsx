import { useState } from 'react';
import { AlertTriangle, Bell, BellRing, Check, Clock, X } from 'lucide-react';
import { formatDateShort, formatTime12h } from '../lib/api.ts';
import type { DoseRecord, DoseStatus, LocalDateTimeInfo } from '../types.ts';
import { StatusIndicator } from './StatusIndicator.tsx';

interface RemindersViewProps {
  dueNow: DoseRecord[];
  upcomingToday: DoseRecord[];
  missedRecent: DoseRecord[];
  localDateTime: LocalDateTimeInfo | null;
  loading: boolean;
  onDoseAction: (doseId: number, status: DoseStatus) => Promise<void>;
  actionLoadingId: number | null;
  browserNotifEnabled: boolean;
  onEnableBrowserNotif: () => Promise<void>;
}

export function RemindersView({
  dueNow,
  upcomingToday,
  missedRecent,
  localDateTime,
  loading,
  onDoseAction,
  actionLoadingId,
  browserNotifEnabled,
  onEnableBrowserNotif,
}: RemindersViewProps) {
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  async function handleRequestNotif() {
    setNotifFeedback(null);
    await onEnableBrowserNotif();
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        setNotifFeedback('Browser notifications are enabled for due doses.');
      } else if (Notification.permission === 'denied') {
        setNotifFeedback('Browser notifications were blocked. In-app reminders remain active.');
      }
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Medicine Reminders</h1>
          <p className="mt-1 text-sm text-slate-500">
            Generated automatically from your schedule{localDateTime ? ` (${localDateTime.timezone})` : ''}. Confirm every dose manually.
          </p>
        </div>

        {typeof Notification !== 'undefined' && (
          <button
            type="button"
            onClick={handleRequestNotif}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              browserNotifEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{browserNotifEnabled ? 'Browser Alerts Active' : 'Enable Browser Notifications'}</span>
          </button>
        )}
      </div>

      {notifFeedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
          {notifFeedback}
        </div>
      )}

      {loading && dueNow.length === 0 && upcomingToday.length === 0 && missedRecent.length === 0 ? (
        <div className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <>
          {/* Due Right Now */}
          <section className="rounded-xl border border-blue-200 bg-white p-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <BellRing className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Due Now ({dueNow.length})
              </h2>
            </div>

            {dueNow.length === 0 ? (
              <p className="py-8 text-sm text-slate-500 text-center">
                You have no pending doses due right now.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueNow.map((dose) => (
                  <div
                    key={dose.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-base font-semibold text-slate-900">
                        It&apos;s time to take your {dose.medicineName} – {dose.dosageLabel}{' '}
                        {dose.instructions.toLowerCase()}.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-medium text-blue-700">
                          Scheduled {formatTime12h(dose.scheduledTime)}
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>TAKEN</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionLoadingId === dose.id}
                        onClick={() => onDoseAction(dose.id, 'SKIPPED')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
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

          {/* Upcoming Today */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <Clock className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Upcoming Today ({upcomingToday.length})
              </h2>
            </div>

            {upcomingToday.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">
                No further doses scheduled later today.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingToday.map((dose) => (
                  <div
                    key={dose.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {dose.medicineName} · {dose.dosageLabel}
                      </p>
                      <p className="text-xs text-slate-500">
                        {dose.instructions} · {dose.medicineType}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-medium tabular-nums text-indigo-700">
                        {formatTime12h(dose.scheduledTime)}
                      </span>
                      <StatusIndicator status={dose.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Missed Recent Doses (Update Later) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Missed Doses ({missedRecent.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Did you take or skip any of these doses? Update their status below.
                </p>
              </div>
            </div>

            {missedRecent.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">
                No missed doses in the last 48 hours.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {missedRecent.map((dose) => (
                  <div
                    key={dose.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {dose.medicineName} · {dose.dosageLabel}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {formatDateShort(dose.scheduledDate)} · {formatTime12h(dose.scheduledTime)} ·{' '}
                        {dose.instructions}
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
            )}
          </section>
        </>
      )}
    </div>
  );
}

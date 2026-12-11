import { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, History, X } from 'lucide-react';
import { apiRequest, formatDateShort, formatIsoDateTime, formatTime12h } from '../lib/api.ts';
import type { DoseRecord, DoseStatus, DoseStatusHistoryEntry } from '../types.ts';
import { StatusIndicator } from './StatusIndicator.tsx';

interface DailyTrackerViewProps {
  defaultDate: string;
  onDoseUpdatedGlobal: () => Promise<void>;
}

interface TrackerResponse {
  date: string;
  todayDate: string;
  doses: DoseRecord[];
  counts: {
    total: number;
    taken: number;
    skipped: number;
    pending: number;
    missed: number;
  };
  adherencePercentage: number;
  medicinesList: Array<{ id: number; name: string }>;
}

function shiftDate(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function DailyTrackerView({ defaultDate, onDoseUpdatedGlobal }: DailyTrackerViewProps) {
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [medicineFilter, setMedicineFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [data, setData] = useState<TrackerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [editingDoseId, setEditingDoseId] = useState<number | null>(null);
  const [auditModal, setAuditModal] = useState<{
    dose: DoseRecord;
    entries: DoseStatusHistoryEntry[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTracker = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ date: selectedDate, status: statusFilter });
      if (medicineFilter) params.set('medicineId', medicineFilter);
      const res = await apiRequest<TrackerResponse>(`/tracker?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load daily tracker.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, medicineFilter, statusFilter]);

  useEffect(() => {
    loadTracker();
  }, [loadTracker]);

  async function handleStatusChange(doseId: number, status: DoseStatus) {
    setActionLoadingId(doseId);
    setError(null);
    try {
      await apiRequest(`/doses/${doseId}/status`, {
        method: 'POST',
        body: { status },
      });
      setEditingDoseId(null);
      await Promise.all([loadTracker(), onDoseUpdatedGlobal()]);
    } catch (err: any) {
      setError(err.message || 'Could not update dose status.');
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleOpenAudit(dose: DoseRecord) {
    try {
      const res = await apiRequest<{ history: DoseStatusHistoryEntry[] }>(`/doses/${dose.id}/history`);
      setAuditModal({ dose, entries: res.history });
    } catch (err: any) {
      setError(err.message || 'Could not load status history.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Daily Medicine Tracker</h1>
          <p className="mt-1 text-sm text-slate-500">
            Confirm or update scheduled doses for today or review previous dates.
          </p>
        </div>

        {/* Date Navigation */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
            aria-label="Previous day"
            className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="relative">
            <Calendar
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Select tracker date"
              className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
            aria-label="Next day"
            className="p-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {data && selectedDate !== data.todayDate && (
            <button
              type="button"
              onClick={() => setSelectedDate(data.todayDate)}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Bar */}
      {data && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 items-center">
          <div>
            <p className="text-xs text-slate-500">Taken</p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-700 tabular-nums">
              {data.counts.taken}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Pending</p>
            <p className="mt-1 font-display text-xl font-bold text-amber-700 tabular-nums">
              {data.counts.pending}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Skipped</p>
            <p className="mt-1 font-display text-xl font-bold text-slate-600 tabular-nums">
              {data.counts.skipped}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Missed</p>
            <p className="mt-1 font-display text-xl font-bold text-red-600 tabular-nums">
              {data.counts.missed}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Adherence</span>
              <span className="font-mono font-semibold tabular-nums text-blue-700">
                {data.adherencePercentage}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.min(100, data.adherencePercentage)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full">
          {(['ALL', 'PENDING', 'TAKEN', 'SKIPPED', 'MISSED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'ALL' ? 'All statuses' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <select
          value={medicineFilter}
          onChange={(e) => setMedicineFilter(e.target.value)}
          aria-label="Filter by medicine"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All medicines</option>
          {data?.medicinesList.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {/* Date-wise Tracker Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading && !data ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading schedule...</div>
        ) : !data || data.doses.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No scheduled doses found for {formatDateShort(selectedDate)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your filters or select a different date.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Dosage</th>
                  <th className="py-3 px-4">Scheduled Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.doses.map((dose) => {
                  const isEditing = editingDoseId === dose.id;
                  return (
                    <tr key={dose.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{dose.medicineName}</p>
                        <p className="text-xs text-slate-500">{dose.instructions}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                        {dose.dosageLabel}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                        {formatTime12h(dose.scheduledTime)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          <StatusIndicator status={dose.status} />
                          {dose.actualActionAt && (
                            <span className="text-[11px] text-slate-400">
                              {formatIsoDateTime(dose.actualActionAt)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {dose.status === 'PENDING' || isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={actionLoadingId === dose.id}
                                onClick={() => handleStatusChange(dose.id, 'TAKEN')}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Taken</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionLoadingId === dose.id}
                                onClick={() => handleStatusChange(dose.id, 'SKIPPED')}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Skipped</span>
                              </button>
                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={() => setEditingDoseId(null)}
                                  className="text-xs text-slate-500 hover:text-slate-700 px-1.5"
                                >
                                  Cancel
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingDoseId(dose.id)}
                              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Update
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenAudit(dose)}
                            title="View status change audit trail"
                            aria-label={`View audit history for ${dose.medicineName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <History className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Status Audit Modal */}
      {auditModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <h2 id="audit-title" className="font-display text-lg font-semibold text-slate-900">
                  Dose Status Audit Trail
                </h2>
                <p className="text-xs text-slate-500">
                  {auditModal.dose.medicineName} · {formatDateShort(auditModal.dose.scheduledDate)}{' '}
                  {formatTime12h(auditModal.dose.scheduledTime)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModal(null)}
                aria-label="Close audit modal"
                className="p-1 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {auditModal.entries.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">
                No status changes recorded yet for this dose.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {auditModal.entries.map((entry) => (
                  <li key={entry.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">
                        {entry.previousStatus || 'NONE'} → {entry.newStatus}
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {formatIsoDateTime(entry.changedAt)}
                      </span>
                    </div>
                    {entry.reason && <p className="text-slate-600">{entry.reason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { apiRequest, formatDateShort, formatIsoDateTime, formatTime12h } from '../lib/api.ts';
import type { DoseRecord } from '../types.ts';
import { StatusIndicator } from './StatusIndicator.tsx';

interface HistoryResponse {
  range: string;
  records: DoseRecord[];
  summary: {
    total: number;
    taken: number;
    skipped: number;
    missed: number;
    pending: number;
    adherencePercentage: number;
  };
  medicinesList: Array<{ id: number; name: string }>;
}

export function HistoryView() {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('weekly');
  const [medicineId, setMedicineId] = useState('');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ range, status });
      if (medicineId) params.set('medicineId', medicineId);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<HistoryResponse>(`/history?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load medicine history.');
    } finally {
      setLoading(false);
    }
  }, [range, medicineId, status, search]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Medicine History</h1>
          <p className="mt-1 text-sm text-slate-500">
            Complete medication log across active and discontinued medicines.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {([
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'all', label: 'All Time' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                range === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Pattern Summary */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs text-slate-500">Scheduled</p>
            <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">
              {data.summary.total}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Taken</p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-700 tabular-nums">
              {data.summary.taken}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Skipped</p>
            <p className="mt-1 font-display text-xl font-bold text-slate-600 tabular-nums">
              {data.summary.skipped}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Missed</p>
            <p className="mt-1 font-display text-xl font-bold text-red-600 tabular-nums">
              {data.summary.missed}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Adherence</p>
            <p className="mt-1 font-display text-xl font-bold text-blue-700 tabular-nums">
              {data.summary.adherencePercentage}%
            </p>
          </div>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine name..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <select
          value={medicineId}
          onChange={(e) => setMedicineId(e.target.value)}
          aria-label="Filter history by medicine"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All medicines</option>
          {data?.medicinesList.map((m) => (
            <option key={m.id} value={String(m.id)}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter history by status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="ALL">All statuses</option>
          <option value="TAKEN">Taken</option>
          <option value="MISSED">Missed</option>
          <option value="SKIPPED">Skipped</option>
          <option value="PENDING">Pending</option>
        </select>
      </div>

      {/* History Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading && !data ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading medication history...</div>
        ) : !data || data.records.length === 0 ? (
          <div className="p-10 text-center">
            <History className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-700">No medication records found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try expanding the time range or clearing search filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Dosage</th>
                  <th className="py-3 px-4">Scheduled Date &amp; Time</th>
                  <th className="py-3 px-4">Confirmed At</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{rec.medicineName}</p>
                      <p className="text-xs text-slate-500">{rec.instructions}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                      {rec.dosageLabel}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                      {formatDateShort(rec.scheduledDate)} · {formatTime12h(rec.scheduledTime)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {formatIsoDateTime(rec.actualActionAt)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusIndicator status={rec.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Eye, Pencil, Pill, Plus, Power, Search, Trash2, X } from 'lucide-react';
import {
  apiRequest,
  formatDateShort,
  formatFrequencyLabel,
  formatIsoDateTime,
  formatTime12h,
} from '../lib/api.ts';
import type { DoseRecord, Medicine, RefillLog } from '../types.ts';
import { StatusIndicator } from './StatusIndicator.tsx';

interface MedicinesViewProps {
  medicines: Medicine[];
  loading: boolean;
  onAddNew: () => void;
  onEdit: (medicine: Medicine) => void;
  onRefresh: () => Promise<void>;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MedicinesView({
  medicines,
  loading,
  onAddNew,
  onEdit,
  onRefresh,
}: MedicinesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [detailData, setDetailData] = useState<{
    medicine: Medicine;
    refills: RefillLog[];
    recentDoses: DoseRecord[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = medicines.filter((m) => {
    if (statusFilter === 'active' && !m.isActive) return false;
    if (statusFilter === 'inactive' && m.isActive) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.medicineType.toLowerCase().includes(q) ||
        m.instructions.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handleViewDetail(id: number) {
    setDetailLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        medicine: Medicine;
        refills: RefillLog[];
        recentDoses: DoseRecord[];
      }>(`/medicines/${id}`);
      setDetailData(res);
    } catch (err: any) {
      setError(err.message || 'Could not load medicine details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleToggleActive(id: number) {
    setBusyId(id);
    setError(null);
    try {
      await apiRequest(`/medicines/${id}/toggle`, { method: 'PATCH' });
      await onRefresh();
      if (detailData?.medicine.id === id) {
        await handleViewDetail(id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update medicine status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: number) {
    setBusyId(id);
    setError(null);
    try {
      await apiRequest(`/medicines/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (detailData?.medicine.id === id) {
        setDetailData(null);
      }
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Failed to delete medicine.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">My Medicines</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage prescriptions, scheduled timings, active status, and available quantities.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Medicine</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Search & Segmented Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by medicine name, type, or instruction..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Medicines List */}
      {loading && medicines.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Pill className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            {medicines.length === 0 ? 'No medicines added yet' : 'No matching medicines'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {medicines.length === 0
              ? 'Add your first prescription or supplement to track doses and stock.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {medicines.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Medicine</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
          {filtered.map((med) => (
            <div
              key={med.id}
              className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/60 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-base font-semibold text-slate-900">{med.name}</h3>
                  <span className="text-xs font-medium text-slate-500">
                    {med.isActive ? 'Active' : 'Inactive'}
                  </span>
                  {med.isLowStock && (
                    <span className="text-xs font-medium text-amber-700">· Low stock</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>{med.medicineType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-medium">{med.dosageLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatFrequencyLabel(med.frequency)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{med.instructions}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    Timings:{' '}
                    <span className="font-mono tabular-nums text-slate-700">
                      {med.schedules.map((s) => formatTime12h(s.scheduledTime)).join(', ')}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Stock: {med.availableQuantity} / {med.totalQuantity} {med.dosageUnit}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleViewDetail(med.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEdit(med)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  disabled={busyId === med.id}
                  onClick={() => handleToggleActive(med.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{med.isActive ? 'Deactivate' : 'Activate'}</span>
                </button>

                {confirmDeleteId === med.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === med.id}
                      onClick={() => handleDelete(med.id)}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(med.id)}
                    aria-label={`Delete ${med.name}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {(detailData || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="medicine-detail-title"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            {detailLoading && !detailData ? (
              <p className="text-sm text-slate-500 py-8 text-center">Loading medicine details...</p>
            ) : detailData ? (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <h2 id="medicine-detail-title" className="font-display text-xl font-bold text-slate-900">
                      {detailData.medicine.name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {detailData.medicine.medicineType} · {detailData.medicine.dosageLabel} ·{' '}
                      {formatFrequencyLabel(detailData.medicine.frequency)} ·{' '}
                      {detailData.medicine.isActive ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailData(null)}
                    aria-label="Close details"
                    className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Instructions</p>
                    <p className="mt-0.5 font-medium text-slate-900">{detailData.medicine.instructions}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Start Date</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {formatDateShort(detailData.medicine.startDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">End Date</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {detailData.medicine.endDate ? formatDateShort(detailData.medicine.endDate) : 'Ongoing'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Available Stock</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {detailData.medicine.availableQuantity} {detailData.medicine.dosageUnit}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500">Scheduled Timings</p>
                  <p className="mt-1 text-sm font-mono tabular-nums text-slate-800">
                    {detailData.medicine.schedules.map((s) => formatTime12h(s.scheduledTime)).join(' · ')}
                  </p>
                  {detailData.medicine.frequency === 'WEEKLY' && detailData.medicine.daysOfWeek.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">
                      Days: {detailData.medicine.daysOfWeek.map((d) => WEEKDAY_NAMES[d]).join(', ')}
                    </p>
                  )}
                </div>

                {detailData.medicine.notes && (
                  <div>
                    <p className="text-xs font-medium text-slate-500">Notes</p>
                    <p className="mt-1 text-sm text-slate-700">{detailData.medicine.notes}</p>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Recent Dose Records</h3>
                  {detailData.recentDoses.length === 0 ? (
                    <p className="text-xs text-slate-500">No doses recorded yet.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailData.recentDoses.slice(0, 6).map((d) => (
                        <div key={d.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                          <span className="font-mono tabular-nums text-slate-700">
                            {formatDateShort(d.scheduledDate)} · {formatTime12h(d.scheduledTime)}
                          </span>
                          <StatusIndicator status={d.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {detailData.refills.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Refill History</h3>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailData.refills.slice(0, 4).map((r) => (
                        <div key={r.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                          <span className="font-mono tabular-nums text-slate-700">
                            +{r.quantityAdded} {detailData.medicine.dosageUnit} (New total: {r.newQuantity})
                          </span>
                          <span className="text-slate-500">{formatIsoDateTime(r.refilledAt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

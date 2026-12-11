import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, PackageCheck, Plus, X } from 'lucide-react';
import { apiRequest, formatIsoDateTime } from '../lib/api.ts';
import type { Medicine, RefillLog } from '../types.ts';

interface RefillsResponse {
  inventory: Medicine[];
  refillHistory: Array<RefillLog & { medicineName: string; dosageUnit: string }>;
}

interface RefillTrackerViewProps {
  onRefillCompleted: () => Promise<void>;
}

export function RefillTrackerView({ onRefillCompleted }: RefillTrackerViewProps) {
  const [data, setData] = useState<RefillsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refillTarget, setRefillTarget] = useState<Medicine | null>(null);
  const [quantityAdded, setQuantityAdded] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRefills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<RefillsResponse>('/refills');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load refill tracker.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRefills();
  }, [loadRefills]);

  async function handleSubmitRefill(e: FormEvent) {
    e.preventDefault();
    if (!refillTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/medicines/${refillTarget.id}/refill`, {
        method: 'POST',
        body: {
          quantityAdded: Number(quantityAdded),
          notes,
        },
      });
      setRefillTarget(null);
      setQuantityAdded('');
      setNotes('');
      await Promise.all([loadRefills(), onRefillCompleted()]);
    } catch (err: any) {
      setError(err.message || 'Could not record refill.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Medicine Refill Tracker</h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor remaining quantities, daily consumption rates, and refill purchases. Stock deducts automatically only when doses are confirmed as Taken.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Inventory Cards / List */}
      {loading && !data ? (
        <div className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : !data || data.inventory.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <PackageCheck className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-700">No medicine inventory tracked yet</p>
          <p className="mt-1 text-xs text-slate-500">Add a medicine first to monitor its remaining stock.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.inventory.map((med) => {
              const pct =
                med.totalQuantity > 0
                  ? Math.min(100, Math.round((med.availableQuantity / med.totalQuantity) * 100))
                  : 0;

              return (
                <div
                  key={med.id}
                  className={`rounded-xl border bg-white p-5 space-y-4 ${
                    med.isLowStock ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900">{med.name}</h2>
                      <p className="text-xs text-slate-500">
                        {med.medicineType} · {med.isActive ? 'Active' : 'Inactive'} · Alert below{' '}
                        <span className="font-mono tabular-nums">{med.lowStockThreshold}</span> {med.dosageUnit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRefillTarget(med);
                        setQuantityAdded('30');
                        setNotes('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Record Refill</span>
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600">
                        Available:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {med.availableQuantity} {med.dosageUnit}
                        </strong>{' '}
                        <span className="text-slate-400">
                          / {med.totalQuantity} {med.dosageUnit}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">{pct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          med.isLowStock ? 'bg-amber-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                    <div>
                      <p className="text-slate-400">Daily usage</p>
                      <p className="font-mono tabular-nums font-medium text-slate-800">
                        {med.dailyUsage} {med.dosageUnit}/day
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Doses left</p>
                      <p className="font-mono tabular-nums font-medium text-slate-800">
                        {med.estimatedRemainingDoses} doses
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Est. days left</p>
                      <p className="font-mono tabular-nums font-medium text-slate-800">
                        {med.estimatedDaysRemaining !== null ? `${med.estimatedDaysRemaining} days` : '—'}
                      </p>
                    </div>
                  </div>

                  {med.alertMessage && (
                    <div className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                      <span>{med.alertMessage}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Refill Purchase History */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Refill &amp; Purchase Log
              </h2>
            </div>

            {data.refillHistory.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No refill purchases logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Medicine</th>
                      <th className="py-3 px-4">Added</th>
                      <th className="py-3 px-4">Previous → New Stock</th>
                      <th className="py-3 px-4">Notes</th>
                      <th className="py-3 px-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.refillHistory.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-medium text-slate-900">{log.medicineName}</td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-emerald-700 font-semibold">
                          +{log.quantityAdded} {log.dosageUnit}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                          {log.previousQuantity} → {log.newQuantity} {log.dosageUnit}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">{log.notes || '—'}</td>
                        <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                          {formatIsoDateTime(log.refilledAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Refill Modal */}
      {refillTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refill-modal-title"
        >
          <form
            onSubmit={handleSubmitRefill}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="refill-modal-title" className="font-display text-lg font-semibold text-slate-900">
                  Record Refill: {refillTarget.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Current available stock: {refillTarget.availableQuantity} {refillTarget.dosageUnit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefillTarget(null)}
                aria-label="Close refill modal"
                className="p-1 rounded-md text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label htmlFor="refill-qty" className="block text-sm font-medium text-slate-700 mb-1.5">
                Quantity purchased ({refillTarget.dosageUnit})
              </label>
              <input
                id="refill-qty"
                type="number"
                step="0.5"
                min="0.5"
                required
                value={quantityAdded}
                onChange={(e) => setQuantityAdded(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="refill-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
                Purchase notes <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="refill-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Pharmacy refill batch #42"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRefillTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? 'Saving...' : 'Save Refill'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

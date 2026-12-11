import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { Medicine } from '../types.ts';

interface MedicineFormViewProps {
  editingMedicine: Medicine | null;
  defaultTodayDate: string;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}

const MEDICINE_TYPES = ['Tablet', 'Capsule', 'Syrup', 'Drops', 'Injection', 'Inhaler', 'Ointment', 'Other'];
const DOSAGE_UNITS = ['tablet', 'capsule', 'ml', 'drop', 'mg', 'puff', 'unit', 'spoon'];
const INSTRUCTIONS = ['After food', 'Before food', 'With food', 'Empty stomach', 'Before bedtime', 'As directed'];
const FREQUENCIES = [
  { value: 'ONCE_DAILY', label: 'Once daily', defaultTimes: ['08:00'] },
  { value: 'TWICE_DAILY', label: 'Twice daily', defaultTimes: ['08:00', '20:00'] },
  { value: 'THREE_TIMES_DAILY', label: 'Three times daily', defaultTimes: ['08:00', '14:00', '20:00'] },
  { value: 'WEEKLY', label: 'Weekly', defaultTimes: ['09:00'] },
  { value: 'CUSTOM', label: 'Custom timings', defaultTimes: ['08:00'] },
];

const WEEKDAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

export function MedicineFormView({
  editingMedicine,
  defaultTodayDate,
  onSaved,
  onCancel,
}: MedicineFormViewProps) {
  const [name, setName] = useState('');
  const [medicineType, setMedicineType] = useState('Tablet');
  const [dosageAmount, setDosageAmount] = useState('1');
  const [dosageUnit, setDosageUnit] = useState('tablet');
  const [frequency, setFrequency] = useState('ONCE_DAILY');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1]);
  const [timings, setTimings] = useState<Array<{ scheduledTime: string; slotLabel: string }>>([
    { scheduledTime: '08:00', slotLabel: 'Morning' },
  ]);
  const [startDate, setStartDate] = useState(defaultTodayDate);
  const [endDate, setEndDate] = useState('');
  const [totalQuantity, setTotalQuantity] = useState('30');
  const [availableQuantity, setAvailableQuantity] = useState('30');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [instructions, setInstructions] = useState('After food');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingMedicine) {
      setName(editingMedicine.name);
      setMedicineType(editingMedicine.medicineType);
      setDosageAmount(String(editingMedicine.dosageAmount));
      setDosageUnit(editingMedicine.dosageUnit);
      setFrequency(editingMedicine.frequency);
      setDaysOfWeek(editingMedicine.daysOfWeek.length > 0 ? editingMedicine.daysOfWeek : [1]);
      setTimings(
        editingMedicine.schedules.length > 0
          ? editingMedicine.schedules.map((s) => ({ scheduledTime: s.scheduledTime, slotLabel: s.slotLabel }))
          : [{ scheduledTime: '08:00', slotLabel: '' }]
      );
      setStartDate(editingMedicine.startDate);
      setEndDate(editingMedicine.endDate || '');
      setTotalQuantity(String(editingMedicine.totalQuantity));
      setAvailableQuantity(String(editingMedicine.availableQuantity));
      setLowStockThreshold(String(editingMedicine.lowStockThreshold));
      setInstructions(editingMedicine.instructions);
      setNotes(editingMedicine.notes || '');
    } else {
      setStartDate(defaultTodayDate);
    }
  }, [editingMedicine, defaultTodayDate]);

  function handleFrequencyChange(nextFreq: string) {
    setFrequency(nextFreq);
    const preset = FREQUENCIES.find((f) => f.value === nextFreq);
    if (preset && !editingMedicine) {
      setTimings(preset.defaultTimes.map((t) => ({ scheduledTime: t, slotLabel: '' })));
    }
  }

  function toggleWeekday(day: number) {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  }

  function addTimingRow() {
    setTimings((prev) => [...prev, { scheduledTime: '12:00', slotLabel: '' }]);
  }

  function removeTimingRow(idx: number) {
    setTimings((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  function updateTiming(idx: number, field: 'scheduledTime' | 'slotLabel', val: string) {
    setTimings((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name,
        medicineType,
        dosageAmount: Number(dosageAmount),
        dosageUnit,
        frequency,
        daysOfWeek: frequency === 'WEEKLY' ? daysOfWeek : [],
        timings,
        startDate,
        endDate: endDate || null,
        totalQuantity: Number(totalQuantity),
        availableQuantity: Number(availableQuantity),
        lowStockThreshold: Number(lowStockThreshold),
        instructions,
        notes,
      };

      if (editingMedicine) {
        await apiRequest(`/medicines/${editingMedicine.id}`, {
          method: 'PUT',
          body: payload,
        });
      } else {
        await apiRequest('/medicines', {
          method: 'POST',
          body: payload,
        });
      }
      await onSaved();
    } catch (err: any) {
      setError(err.message || 'Could not save medicine.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {editingMedicine ? `Edit ${editingMedicine.name}` : 'Add Medicine'}
          </h1>
          <p className="text-sm text-slate-500">
            Configure dosage, schedule timings, instructions, and refill inventory.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="med-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Medicine name
            </label>
            <input
              id="med-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Paracetamol 500mg"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="med-type" className="block text-sm font-medium text-slate-700 mb-1.5">
              Medicine type
            </label>
            <select
              id="med-type"
              value={medicineType}
              onChange={(e) => setMedicineType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {MEDICINE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="dosage-amt" className="block text-sm font-medium text-slate-700 mb-1.5">
              Dosage amount
            </label>
            <input
              id="dosage-amt"
              type="number"
              step="0.25"
              min="0.25"
              required
              value={dosageAmount}
              onChange={(e) => setDosageAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="dosage-unit" className="block text-sm font-medium text-slate-700 mb-1.5">
              Dosage unit
            </label>
            <select
              id="dosage-unit"
              value={dosageUnit}
              onChange={(e) => setDosageUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {DOSAGE_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="med-instructions" className="block text-sm font-medium text-slate-700 mb-1.5">
              Instructions
            </label>
            <select
              id="med-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {INSTRUCTIONS.map((inst) => (
                <option key={inst} value={inst}>
                  {inst}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Frequency & Timings */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="med-frequency" className="block text-sm font-medium text-slate-700 mb-1.5">
              Frequency
            </label>
            <select
              id="med-frequency"
              value={frequency}
              onChange={(e) => handleFrequencyChange(e.target.value)}
              className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          {frequency === 'WEEKLY' && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">Days of week</p>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const selected = daysOfWeek.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => toggleWeekday(day.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-slate-700">Scheduled timings</p>
              <button
                type="button"
                onClick={addTimingRow}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add timing</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {timings.map((slot, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <input
                    type="time"
                    required
                    value={slot.scheduledTime}
                    onChange={(e) => updateTiming(idx, 'scheduledTime', e.target.value)}
                    aria-label={`Dose timing ${idx + 1}`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <input
                    type="text"
                    value={slot.slotLabel}
                    onChange={(e) => updateTiming(idx, 'slotLabel', e.target.value)}
                    placeholder="Label (e.g., Morning, After lunch)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  {timings.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeTimingRow(idx)}
                      aria-label="Remove timing"
                      className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Dates & Inventory */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="start-date" className="block text-sm font-medium text-slate-700 mb-1.5">
              Start date
            </label>
            <input
              id="start-date"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="end-date" className="block text-sm font-medium text-slate-700 mb-1.5">
              End date <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="total-qty" className="block text-sm font-medium text-slate-700 mb-1.5">
              Total quantity purchased
            </label>
            <input
              id="total-qty"
              type="number"
              min="0"
              step="0.5"
              required
              value={totalQuantity}
              onChange={(e) => {
                setTotalQuantity(e.target.value);
                if (!editingMedicine) setAvailableQuantity(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="avail-qty" className="block text-sm font-medium text-slate-700 mb-1.5">
              Current available quantity
            </label>
            <input
              id="avail-qty"
              type="number"
              min="0"
              step="0.5"
              required
              value={availableQuantity}
              onChange={(e) => setAvailableQuantity(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label htmlFor="low-threshold" className="block text-sm font-medium text-slate-700 mb-1.5">
              Low-stock alert threshold
            </label>
            <input
              id="low-threshold"
              type="number"
              min="0"
              step="0.5"
              required
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="med-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Additional notes <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            id="med-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Storage instructions, prescriber notes, or side-effect reminders..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Saving...' : editingMedicine ? 'Save Changes' : 'Add Medicine'}
          </button>
        </div>
      </form>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileHeart, Pencil, Shield, Trash2 } from 'lucide-react';
import { apiRequest, formatIsoDateTime } from '../lib/api.ts';
import type { HealthRecord } from '../types.ts';

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function HealthRecordsView() {
  const [record, setRecord] = useState<HealthRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form state
  const [bloodGroup, setBloodGroup] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [allergies, setAllergies] = useState('');
  const [medicalConditions, setMedicalConditions] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [doctorSpecialty, setDoctorSpecialty] = useState('');
  const [notes, setNotes] = useState('');

  const populateForm = (rec: HealthRecord | null) => {
    setBloodGroup(rec?.bloodGroup || '');
    setHeightCm(rec?.heightCm !== null && rec?.heightCm !== undefined ? String(rec.heightCm) : '');
    setWeightKg(rec?.weightKg !== null && rec?.weightKg !== undefined ? String(rec.weightKg) : '');
    setAllergies(rec?.allergies || '');
    setMedicalConditions(rec?.medicalConditions || '');
    setEmergencyContactName(rec?.emergencyContactName || '');
    setEmergencyContactPhone(rec?.emergencyContactPhone || '');
    setDoctorName(rec?.doctorName || '');
    setDoctorPhone(rec?.doctorPhone || '');
    setDoctorSpecialty(rec?.doctorSpecialty || '');
    setNotes(rec?.notes || '');
  };

  const loadRecord = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ healthRecord: HealthRecord | null }>('/health-record');
      setRecord(res.healthRecord);
      populateForm(res.healthRecord);
      if (!res.healthRecord) {
        setEditing(false);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load health record.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecord();
  }, [loadRecord]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ healthRecord: HealthRecord }>('/health-record', {
        method: 'PUT',
        body: {
          bloodGroup,
          heightCm: heightCm ? Number(heightCm) : null,
          weightKg: weightKg ? Number(weightKg) : null,
          allergies,
          medicalConditions,
          emergencyContactName,
          emergencyContactPhone,
          doctorName,
          doctorPhone,
          doctorSpecialty,
          notes,
        },
      });
      setRecord(res.healthRecord);
      populateForm(res.healthRecord);
      setEditing(false);
      setSuccessMsg('Personal health record saved.');
    } catch (err: any) {
      setError(err.message || 'Could not save health record.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/health-record', { method: 'DELETE' });
      setRecord(null);
      populateForm(null);
      setConfirmDelete(false);
      setEditing(false);
      setSuccessMsg('Personal health record deleted.');
    } catch (err: any) {
      setError(err.message || 'Could not delete health record.');
    } finally {
      setSubmitting(false);
    }
  }

  const bmi =
    record?.heightCm && record?.weightKg
      ? Math.round((record.weightKg / Math.pow(record.heightCm / 100, 2)) * 10) / 10
      : null;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Personal Health Records</h1>
          <p className="mt-1 text-sm text-slate-500">
            Maintain private baseline health details, allergies, emergency contacts, and primary care information.
          </p>
        </div>

        {record && !editing && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                populateForm(record);
                setEditing(true);
                setSuccessMsg(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit Record</span>
            </button>
            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDelete}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-950">
        <Shield className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
        <span>
          Your health records are strictly private to your account. MedCare stores this information for reference only and does not provide automated medical diagnoses or prescription advice.
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : !record && !editing ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <FileHeart className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No personal health record added yet
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Add your blood group, allergies, medical conditions, emergency contact, and doctor information for quick reference.
          </p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            Add Health Record
          </button>
        </div>
      ) : editing ? (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="hr-blood" className="block text-sm font-medium text-slate-700 mb-1.5">
                Blood group
              </label>
              <select
                id="hr-blood"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hr-height" className="block text-sm font-medium text-slate-700 mb-1.5">
                Height (cm)
              </label>
              <input
                id="hr-height"
                type="number"
                step="0.1"
                min="30"
                max="300"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="e.g., 172"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="hr-weight" className="block text-sm font-medium text-slate-700 mb-1.5">
                Weight (kg)
              </label>
              <input
                id="hr-weight"
                type="number"
                step="0.1"
                min="1"
                max="500"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="e.g., 68.5"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="hr-allergies" className="block text-sm font-medium text-slate-700 mb-1.5">
                Allergies
              </label>
              <textarea
                id="hr-allergies"
                rows={3}
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="Medication, food, or environmental allergies..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="hr-conditions" className="block text-sm font-medium text-slate-700 mb-1.5">
                Existing medical conditions
              </label>
              <textarea
                id="hr-conditions"
                rows={3}
                value={medicalConditions}
                onChange={(e) => setMedicalConditions(e.target.value)}
                placeholder="e.g., Hypertension, Type 2 Diabetes, Asthma..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="hr-emg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                Emergency contact name
              </label>
              <input
                id="hr-emg-name"
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Full name & relationship"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="hr-emg-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                Emergency contact phone
              </label>
              <input
                id="hr-emg-phone"
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="+1 (555) 010-2030"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="hr-doc-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                Doctor name
              </label>
              <input
                id="hr-doc-name"
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Dr. Sarah Lin"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="hr-doc-spec" className="block text-sm font-medium text-slate-700 mb-1.5">
                Specialty / Clinic
              </label>
              <input
                id="hr-doc-spec"
                type="text"
                value={doctorSpecialty}
                onChange={(e) => setDoctorSpecialty(e.target.value)}
                placeholder="Primary Care"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="hr-doc-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                Doctor phone
              </label>
              <input
                id="hr-doc-phone"
                type="tel"
                value={doctorPhone}
                onChange={(e) => setDoctorPhone(e.target.value)}
                placeholder="+1 (555) 014-8899"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hr-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
              Additional health notes
            </label>
            <textarea
              id="hr-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Insurance ID, pharmacy details, or personal notes..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                populateForm(record);
                setEditing(false);
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Health Record'}
            </button>
          </div>
        </form>
      ) : record ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Blood Group</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                {record.bloodGroup || '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Height</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {record.heightCm !== null ? `${record.heightCm} cm` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Weight</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                {record.weightKg !== null ? `${record.weightKg} kg` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Calculated BMI</p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-700 tabular-nums">
                {bmi !== null ? bmi : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Medical Summary</h2>
              <div>
                <p className="text-xs font-medium text-slate-500">Allergies</p>
                <p className="mt-1 text-sm text-slate-800 whitespace-pre-line">
                  {record.allergies || 'None recorded'}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500">Existing Medical Conditions</p>
                <p className="mt-1 text-sm text-slate-800 whitespace-pre-line">
                  {record.medicalConditions || 'None recorded'}
                </p>
              </div>
              {record.notes && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-500">Additional Notes</p>
                  <p className="mt-1 text-sm text-slate-800 whitespace-pre-line">{record.notes}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Contacts &amp; Care Team</h2>
              <div>
                <p className="text-xs font-medium text-slate-500">Emergency Contact</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {record.emergencyContactName || 'Not specified'}
                </p>
                {record.emergencyContactPhone && (
                  <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                    {record.emergencyContactPhone}
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500">Primary Physician</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {record.doctorName || 'Not specified'}
                  {record.doctorSpecialty ? ` · ${record.doctorSpecialty}` : ''}
                </p>
                {record.doctorPhone && (
                  <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                    {record.doctorPhone}
                  </p>
                )}
              </div>
              <p className="pt-3 border-t border-slate-100 text-xs text-slate-400">
                Last updated {formatIsoDateTime(record.updatedAt)}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

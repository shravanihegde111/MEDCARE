import { Router, type Response } from 'express';
import {
  clearSessionCookie,
  createSession,
  csrfProtection,
  extractSessionToken,
  getUserFromRequest,
  hashPassword,
  requireAuth,
  revokeSession,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { db, withTransaction } from './db.ts';
import {
  addDaysToDateStr,
  getUserLocalDateTime,
  parseTimeToMinutes,
  sanitizeTimezone,
  syncUserDoses,
} from './scheduler.ts';

export const apiRouter = Router();

apiRouter.use(csrfProtection);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

function isValidDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

function computeAdherence(taken: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((taken / total) * 1000) / 10;
}

function enrichMedicineRow(row: any, schedules: Array<{ id: number; scheduled_time: string; slot_label: string | null }>) {
  const dosageAmount = Number(row.dosage_amount);
  const availableQuantity = Number(row.available_quantity);
  const totalQuantity = Number(row.total_quantity);
  const lowStockThreshold = Number(row.low_stock_threshold);

  let daysOfWeek: number[] = [];
  if (row.days_of_week) {
    try {
      daysOfWeek = JSON.parse(row.days_of_week);
    } catch {
      daysOfWeek = [];
    }
  }

  const dosesPerScheduledDay = schedules.length;
  let dailyUsage = dosesPerScheduledDay * dosageAmount;
  if (row.frequency === 'WEEKLY') {
    const activeDays = daysOfWeek.length > 0 ? daysOfWeek.length : 1;
    dailyUsage = (dosesPerScheduledDay * dosageAmount * activeDays) / 7;
  }

  const estimatedRemainingDoses = dosageAmount > 0 ? Math.floor(availableQuantity / dosageAmount) : 0;
  const estimatedDaysRemaining = dailyUsage > 0 ? Math.floor(availableQuantity / dailyUsage) : null;
  const isLowStock =
    Number(row.is_active) === 1 &&
    (availableQuantity <= lowStockThreshold || (estimatedDaysRemaining !== null && estimatedDaysRemaining <= 3));

  return {
    id: Number(row.id),
    name: row.name,
    medicineType: row.medicine_type,
    dosageAmount,
    dosageUnit: row.dosage_unit,
    dosageLabel: row.dosage_label,
    frequency: row.frequency,
    daysOfWeek,
    startDate: row.start_date,
    endDate: row.end_date,
    totalQuantity,
    availableQuantity,
    lowStockThreshold,
    instructions: row.instructions,
    notes: row.notes || '',
    isActive: Number(row.is_active) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    schedules: schedules.map((s) => ({
      id: Number(s.id),
      scheduledTime: s.scheduled_time,
      slotLabel: s.slot_label || '',
    })),
    dailyUsage: Math.round(dailyUsage * 100) / 100,
    estimatedRemainingDoses,
    estimatedDaysRemaining,
    isLowStock,
  };
}

// ==================== AUTH ROUTES ====================

apiRouter.post('/auth/register', (req, res: Response) => {
  const { fullName, email, password, confirmPassword, age, gender, timezone } = req.body || {};

  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  let parsedAge: number | null = null;
  if (age !== undefined && age !== null && age !== '') {
    const n = Number(age);
    if (!Number.isInteger(n) || n < 1 || n > 120) {
      res.status(400).json({ error: 'Age must be a whole number between 1 and 120.' });
      return;
    }
    parsedAge = n;
  }

  const normalizedGender =
    typeof gender === 'string' && gender.trim() ? gender.trim().slice(0, 40) : null;
  const normalizedEmail = email.trim().toLowerCase();
  const safeTimezone = sanitizeTimezone(timezone);

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const nowIso = new Date().toISOString();

  const insertRes = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, age, gender, timezone, grace_period_minutes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 60, ?)`
    )
    .run(fullName.trim(), normalizedEmail, passwordHash, parsedAge, normalizedGender, safeTimezone, nowIso);

  const userId = Number(insertRes.lastInsertRowid);
  const { token, expiresAt } = createSession(userId, true);
  setSessionCookie(res, req, token, true, expiresAt);

  res.status(201).json({
    token,
    user: {
      id: userId,
      fullName: fullName.trim(),
      email: normalizedEmail,
      age: parsedAge,
      gender: normalizedGender,
      timezone: safeTimezone,
      gracePeriodMinutes: 60,
      createdAt: nowIso,
    },
  });
});

apiRouter.post('/auth/login', (req, res: Response) => {
  const { email, password, rememberMe, timezone } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const userRow = db
    .prepare(
      `SELECT id, full_name, email, password_hash, age, gender, timezone, grace_period_minutes, created_at
       FROM users WHERE email = ?`
    )
    .get(normalizedEmail) as
    | {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
        age: number | null;
        gender: string | null;
        timezone: string;
        grace_period_minutes: number;
        created_at: string;
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  let effectiveTz = userRow.timezone;
  if (typeof timezone === 'string' && timezone.trim() && userRow.timezone === 'UTC') {
    effectiveTz = sanitizeTimezone(timezone);
    db.prepare(`UPDATE users SET timezone = ? WHERE id = ?`).run(effectiveTz, userRow.id);
  }

  const remember = Boolean(rememberMe);
  const { token, expiresAt } = createSession(Number(userRow.id), remember);
  setSessionCookie(res, req, token, remember, expiresAt);
  syncUserDoses(Number(userRow.id));

  res.json({
    token,
    user: {
      id: Number(userRow.id),
      fullName: userRow.full_name,
      email: userRow.email,
      age: userRow.age !== null ? Number(userRow.age) : null,
      gender: userRow.gender,
      timezone: effectiveTz,
      gracePeriodMinutes: Number(userRow.grace_period_minutes || 60),
      createdAt: userRow.created_at,
    },
  });
});

apiRouter.post('/auth/logout', (req, res: Response) => {
  const token = extractSessionToken(req);
  if (token) {
    revokeSession(token);
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

apiRouter.post('/auth/forgot-password', (req, res: Response) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || !isValidEmail(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  res.json({
    message:
      'Password reset emails require an outbound email provider configured on the server. If you are already signed in, you can change your password anytime from Profile.',
  });
});

apiRouter.get('/auth/me', (req, res: Response) => {
  const resolved = getUserFromRequest(req);
  if (!resolved) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  res.json({ user: resolved.user });
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const { fullName, age, gender, timezone, gracePeriodMinutes } = req.body || {};

  if (typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }

  let parsedAge: number | null = null;
  if (age !== undefined && age !== null && age !== '') {
    const n = Number(age);
    if (!Number.isInteger(n) || n < 1 || n > 120) {
      res.status(400).json({ error: 'Age must be between 1 and 120.' });
      return;
    }
    parsedAge = n;
  }

  const normalizedGender =
    typeof gender === 'string' && gender.trim() ? gender.trim().slice(0, 40) : null;
  const safeTz = sanitizeTimezone(timezone || req.user!.timezone);
  const parsedGrace = Number(gracePeriodMinutes ?? req.user!.gracePeriodMinutes);
  if (!Number.isInteger(parsedGrace) || parsedGrace < 10 || parsedGrace > 720) {
    res.status(400).json({ error: 'Grace period must be between 10 and 720 minutes.' });
    return;
  }

  db.prepare(
    `UPDATE users
     SET full_name = ?, age = ?, gender = ?, timezone = ?, grace_period_minutes = ?
     WHERE id = ?`
  ).run(fullName.trim(), parsedAge, normalizedGender, safeTz, parsedGrace, userId);

  syncUserDoses(userId);

  res.json({
    user: {
      ...req.user!,
      fullName: fullName.trim(),
      age: parsedAge,
      gender: normalizedGender,
      timezone: safeTz,
      gracePeriodMinutes: parsedGrace,
    },
  });
});

apiRouter.put('/auth/password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const { currentPassword, newPassword, confirmPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Current and new passwords are required.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(userId) as
    | { password_hash: string }
    | undefined;
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(nextHash, userId);
  res.json({ ok: true });
});

// ==================== DASHBOARD & REMINDERS ====================

apiRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  syncUserDoses(user.id);
  const localNow = getUserLocalDateTime(user.timezone);

  const activeMedicinesCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM medicines WHERE user_id = ? AND is_active = 1`)
    .get(user.id) as { cnt: number };

  const totalMedicinesCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM medicines WHERE user_id = ?`)
    .get(user.id) as { cnt: number };

  const todayDoses = db
    .prepare(
      `SELECT * FROM dose_records
       WHERE user_id = ? AND scheduled_date = ?
       ORDER BY scheduled_time ASC, id ASC`
    )
    .all(user.id, localNow.dateStr) as Array<any>;

  let takenToday = 0;
  let pendingToday = 0;
  let skippedToday = 0;
  let missedToday = 0;

  const dueReminders: Array<any> = [];
  const upcomingReminders: Array<any> = [];

  for (const d of todayDoses) {
    if (d.status === 'TAKEN') takenToday++;
    else if (d.status === 'SKIPPED') skippedToday++;
    else if (d.status === 'MISSED') missedToday++;
    else if (d.status === 'PENDING') {
      pendingToday++;
      const schedMins = parseTimeToMinutes(d.scheduled_time);
      if (schedMins <= localNow.minutesOfDay) {
        dueReminders.push(d);
      } else {
        upcomingReminders.push(d);
      }
    }
  }

  const overallTotals = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'TAKEN' THEN 1 ELSE 0 END) as taken
       FROM dose_records
       WHERE user_id = ?`
    )
    .get(user.id) as { total: number; taken: number | null };

  const medRows = db
    .prepare(`SELECT * FROM medicines WHERE user_id = ? AND is_active = 1 ORDER BY name ASC`)
    .all(user.id) as Array<any>;

  const schedStmt = db.prepare(
    `SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_time ASC`
  );

  const lowStockAlerts = medRows
    .map((m) => enrichMedicineRow(m, schedStmt.all(m.id, user.id) as any))
    .filter((m) => m.isLowStock);

  const scheduledToday = todayDoses.length;
  const adherenceToday = computeAdherence(takenToday, scheduledToday);
  const overallAdherence = computeAdherence(Number(overallTotals.taken || 0), Number(overallTotals.total || 0));

  res.json({
    localDateTime: localNow,
    stats: {
      activeMedicines: Number(activeMedicinesCountRow.cnt || 0),
      totalMedicines: Number(totalMedicinesCountRow.cnt || 0),
      scheduledToday,
      takenToday,
      pendingToday,
      skippedToday,
      missedToday,
      adherenceToday,
      overallAdherence,
    },
    dueReminders: dueReminders.map(mapDoseRecord),
    upcomingReminders: upcomingReminders.map(mapDoseRecord),
    missedTodayList: todayDoses.filter((d) => d.status === 'MISSED').map(mapDoseRecord),
    lowStockAlerts,
  });
});

apiRouter.get('/reminders', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  syncUserDoses(user.id);
  const localNow = getUserLocalDateTime(user.timezone);
  const yesterdayStr = addDaysToDateStr(localNow.dateStr, -1);

  const todayDoses = db
    .prepare(
      `SELECT * FROM dose_records
       WHERE user_id = ? AND scheduled_date = ?
       ORDER BY scheduled_time ASC, id ASC`
    )
    .all(user.id, localNow.dateStr) as Array<any>;

  const dueNow: Array<any> = [];
  const upcomingToday: Array<any> = [];

  for (const d of todayDoses) {
    if (d.status === 'PENDING') {
      const schedMins = parseTimeToMinutes(d.scheduled_time);
      if (schedMins <= localNow.minutesOfDay) {
        dueNow.push(mapDoseRecord(d));
      } else {
        upcomingToday.push(mapDoseRecord(d));
      }
    }
  }

  const missedRecent = db
    .prepare(
      `SELECT * FROM dose_records
       WHERE user_id = ? AND status = 'MISSED' AND scheduled_date >= ? AND scheduled_date <= ?
       ORDER BY scheduled_date DESC, scheduled_time DESC`
    )
    .all(user.id, yesterdayStr, localNow.dateStr) as Array<any>;

  res.json({
    localDateTime: localNow,
    dueNow,
    upcomingToday,
    missedRecent: missedRecent.map(mapDoseRecord),
  });
});

// ==================== MEDICINES CRUD ====================

apiRouter.get('/medicines', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const rows = db
    .prepare(`SELECT * FROM medicines WHERE user_id = ? ORDER BY is_active DESC, name ASC`)
    .all(userId) as Array<any>;

  const schedStmt = db.prepare(
    `SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_time ASC`
  );

  const medicines = rows.map((r) => enrichMedicineRow(r, schedStmt.all(r.id, userId) as any));
  res.json({ medicines });
});

apiRouter.get('/medicines/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medId = Number(req.params.id);
  if (!Number.isInteger(medId)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }

  const row = db
    .prepare(`SELECT * FROM medicines WHERE id = ? AND user_id = ?`)
    .get(medId, userId) as any;

  if (!row) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const schedules = db
    .prepare(
      `SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_time ASC`
    )
    .all(medId, userId) as Array<any>;

  const refills = db
    .prepare(
      `SELECT * FROM medicine_refills WHERE medicine_id = ? AND user_id = ? ORDER BY refilled_at DESC LIMIT 20`
    )
    .all(medId, userId) as Array<any>;

  const recentDoses = db
    .prepare(
      `SELECT * FROM dose_records WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_date DESC, scheduled_time DESC LIMIT 20`
    )
    .all(medId, userId) as Array<any>;

  res.json({
    medicine: enrichMedicineRow(row, schedules),
    refills: refills.map(mapRefillRow),
    recentDoses: recentDoses.map(mapDoseRecord),
  });
});

function validateMedicinePayload(body: any) {
  const {
    name,
    medicineType,
    dosageAmount,
    dosageUnit,
    frequency,
    daysOfWeek,
    timings,
    startDate,
    endDate,
    totalQuantity,
    availableQuantity,
    lowStockThreshold,
    instructions,
    notes,
  } = body || {};

  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 120) {
    return { error: 'Medicine name is required (max 120 characters).' };
  }
  if (typeof medicineType !== 'string' || !medicineType.trim()) {
    return { error: 'Medicine type is required.' };
  }
  const parsedAmount = Number(dosageAmount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return { error: 'Dosage amount must be greater than 0.' };
  }
  if (typeof dosageUnit !== 'string' || !dosageUnit.trim()) {
    return { error: 'Dosage unit is required (e.g., tablet, ml, capsule).' };
  }
  if (typeof frequency !== 'string' || !frequency.trim()) {
    return { error: 'Frequency is required.' };
  }
  if (!Array.isArray(timings) || timings.length === 0) {
    return { error: 'At least one medicine timing is required.' };
  }

  const normalizedTimings: Array<{ scheduledTime: string; slotLabel: string }> = [];
  const seenTimes = new Set<string>();
  for (const t of timings) {
    const timeVal = typeof t === 'string' ? t.trim() : typeof t?.scheduledTime === 'string' ? t.scheduledTime.trim() : '';
    const slotLabel = typeof t === 'object' && typeof t?.slotLabel === 'string' ? t.slotLabel.trim().slice(0, 40) : '';
    if (!isValidTime(timeVal)) {
      return { error: `Invalid timing "${timeVal}". Use 24-hour HH:MM format.` };
    }
    if (!seenTimes.has(timeVal)) {
      seenTimes.add(timeVal);
      normalizedTimings.push({ scheduledTime: timeVal, slotLabel });
    }
  }
  normalizedTimings.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));

  if (typeof startDate !== 'string' || !isValidDate(startDate)) {
    return { error: 'Valid start date (YYYY-MM-DD) is required.' };
  }
  let cleanEndDate: string | null = null;
  if (typeof endDate === 'string' && endDate.trim() !== '') {
    if (!isValidDate(endDate.trim())) {
      return { error: 'End date must be in YYYY-MM-DD format.' };
    }
    if (endDate.trim() < startDate) {
      return { error: 'End date cannot be earlier than start date.' };
    }
    cleanEndDate = endDate.trim();
  }

  const parsedTotalQty = Number(totalQuantity);
  const parsedAvailQty = availableQuantity !== undefined && availableQuantity !== '' ? Number(availableQuantity) : parsedTotalQty;
  const parsedThreshold = lowStockThreshold !== undefined && lowStockThreshold !== '' ? Number(lowStockThreshold) : 5;

  if (!Number.isFinite(parsedTotalQty) || parsedTotalQty < 0) {
    return { error: 'Total quantity purchased must be 0 or greater.' };
  }
  if (!Number.isFinite(parsedAvailQty) || parsedAvailQty < 0) {
    return { error: 'Available quantity must be 0 or greater.' };
  }
  if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0) {
    return { error: 'Low stock threshold must be 0 or greater.' };
  }

  let cleanDaysOfWeek: number[] = [];
  if (Array.isArray(daysOfWeek)) {
    cleanDaysOfWeek = Array.from(
      new Set(daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
    );
  }

  const cleanUnit = dosageUnit.trim().slice(0, 30);
  const dosageLabel = `${parsedAmount} ${cleanUnit}${parsedAmount > 1 && ['tablet', 'capsule', 'drop', 'puff'].includes(cleanUnit.toLowerCase()) ? 's' : ''}`;

  return {
    data: {
      name: name.trim(),
      medicineType: medicineType.trim().slice(0, 40),
      dosageAmount: parsedAmount,
      dosageUnit: cleanUnit,
      dosageLabel,
      frequency: frequency.trim().slice(0, 40),
      daysOfWeek: cleanDaysOfWeek,
      timings: normalizedTimings,
      startDate,
      endDate: cleanEndDate,
      totalQuantity: parsedTotalQty,
      availableQuantity: parsedAvailQty,
      lowStockThreshold: parsedThreshold,
      instructions:
        typeof instructions === 'string' && instructions.trim()
          ? instructions.trim().slice(0, 60)
          : 'As directed',
      notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
    },
  };
}

apiRouter.post('/medicines', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const validated = validateMedicinePayload(req.body);
  if ('error' in validated) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const d = validated.data;
  const nowIso = new Date().toISOString();

  const newMedId = withTransaction(() => {
    const medRes = db
      .prepare(
        `INSERT INTO medicines (
           user_id, name, medicine_type, dosage_amount, dosage_unit, dosage_label,
           frequency, days_of_week, start_date, end_date,
           total_quantity, available_quantity, low_stock_threshold,
           instructions, notes, is_active, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        userId,
        d.name,
        d.medicineType,
        d.dosageAmount,
        d.dosageUnit,
        d.dosageLabel,
        d.frequency,
        d.daysOfWeek.length > 0 ? JSON.stringify(d.daysOfWeek) : null,
        d.startDate,
        d.endDate,
        d.totalQuantity,
        d.availableQuantity,
        d.lowStockThreshold,
        d.instructions,
        d.notes,
        nowIso,
        nowIso
      );

    const medId = Number(medRes.lastInsertRowid);
    const schedStmt = db.prepare(
      `INSERT INTO medicine_schedules (medicine_id, user_id, scheduled_time, slot_label) VALUES (?, ?, ?, ?)`
    );
    for (const t of d.timings) {
      schedStmt.run(medId, userId, t.scheduledTime, t.slotLabel || null);
    }
    return medId;
  });

  syncUserDoses(userId);

  const row = db.prepare(`SELECT * FROM medicines WHERE id = ?`).get(newMedId) as any;
  const schedules = db
    .prepare(`SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ?`)
    .all(newMedId) as Array<any>;

  res.status(201).json({ medicine: enrichMedicineRow(row, schedules) });
});

apiRouter.put('/medicines/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medId = Number(req.params.id);
  if (!Number.isInteger(medId)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }

  const existing = db.prepare(`SELECT * FROM medicines WHERE id = ? AND user_id = ?`).get(medId, userId);
  if (!existing) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const validated = validateMedicinePayload(req.body);
  if ('error' in validated) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const d = validated.data;
  const nowIso = new Date().toISOString();
  const localNow = getUserLocalDateTime(req.user!.timezone);

  withTransaction(() => {
    db.prepare(
      `UPDATE medicines SET
         name = ?, medicine_type = ?, dosage_amount = ?, dosage_unit = ?, dosage_label = ?,
         frequency = ?, days_of_week = ?, start_date = ?, end_date = ?,
         total_quantity = ?, available_quantity = ?, low_stock_threshold = ?,
         instructions = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      d.name,
      d.medicineType,
      d.dosageAmount,
      d.dosageUnit,
      d.dosageLabel,
      d.frequency,
      d.daysOfWeek.length > 0 ? JSON.stringify(d.daysOfWeek) : null,
      d.startDate,
      d.endDate,
      d.totalQuantity,
      d.availableQuantity,
      d.lowStockThreshold,
      d.instructions,
      d.notes,
      nowIso,
      medId,
      userId
    );

    db.prepare(`DELETE FROM medicine_schedules WHERE medicine_id = ? AND user_id = ?`).run(medId, userId);
    const schedStmt = db.prepare(
      `INSERT INTO medicine_schedules (medicine_id, user_id, scheduled_time, slot_label) VALUES (?, ?, ?, ?)`
    );
    for (const t of d.timings) {
      schedStmt.run(medId, userId, t.scheduledTime, t.slotLabel || null);
    }

    // Remove untouched PENDING doses for today whose times are no longer in the schedule
    const validTimes = new Set(d.timings.map((t) => t.scheduledTime));
    const todaysPending = db
      .prepare(
        `SELECT id, scheduled_time FROM dose_records
         WHERE medicine_id = ? AND user_id = ? AND scheduled_date = ? AND status = 'PENDING'`
      )
      .all(medId, userId, localNow.dateStr) as Array<{ id: number; scheduled_time: string }>;

    for (const pd of todaysPending) {
      if (!validTimes.has(pd.scheduled_time)) {
        db.prepare(`DELETE FROM dose_records WHERE id = ?`).run(pd.id);
      } else {
        db.prepare(
          `UPDATE dose_records SET
             medicine_name_snapshot = ?, medicine_type_snapshot = ?, dosage_label_snapshot = ?,
             dosage_amount_snapshot = ?, dosage_unit_snapshot = ?, instructions_snapshot = ?, updated_at = ?
           WHERE id = ?`
        ).run(d.name, d.medicineType, d.dosageLabel, d.dosageAmount, d.dosageUnit, d.instructions, nowIso, pd.id);
      }
    }
  });

  syncUserDoses(userId);

  const row = db.prepare(`SELECT * FROM medicines WHERE id = ?`).get(medId) as any;
  const schedules = db
    .prepare(`SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ?`)
    .all(medId) as Array<any>;

  res.json({ medicine: enrichMedicineRow(row, schedules) });
});

apiRouter.patch('/medicines/:id/toggle', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medId = Number(req.params.id);
  if (!Number.isInteger(medId)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }

  const row = db
    .prepare(`SELECT id, is_active FROM medicines WHERE id = ? AND user_id = ?`)
    .get(medId, userId) as { id: number; is_active: number } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const nextActive = row.is_active === 1 ? 0 : 1;
  db.prepare(`UPDATE medicines SET is_active = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
    nextActive,
    new Date().toISOString(),
    medId,
    userId
  );

  if (nextActive === 1) {
    syncUserDoses(userId);
  }

  const updated = db.prepare(`SELECT * FROM medicines WHERE id = ?`).get(medId) as any;
  const schedules = db
    .prepare(`SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ?`)
    .all(medId) as Array<any>;

  res.json({ medicine: enrichMedicineRow(updated, schedules) });
});

apiRouter.delete('/medicines/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medId = Number(req.params.id);
  if (!Number.isInteger(medId)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }

  const resDel = db.prepare(`DELETE FROM medicines WHERE id = ? AND user_id = ?`).run(medId, userId);
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  res.json({ ok: true });
});

apiRouter.post('/medicines/:id/refill', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medId = Number(req.params.id);
  const { quantityAdded, notes } = req.body || {};

  if (!Number.isInteger(medId)) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }
  const added = Number(quantityAdded);
  if (!Number.isFinite(added) || added <= 0) {
    res.status(400).json({ error: 'Refill quantity must be greater than 0.' });
    return;
  }

  const med = db
    .prepare(`SELECT * FROM medicines WHERE id = ? AND user_id = ?`)
    .get(medId, userId) as any;

  if (!med) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const prevQty = Number(med.available_quantity);
  const newQty = Math.round((prevQty + added) * 100) / 100;
  const newTotal = Math.round((Number(med.total_quantity) + added) * 100) / 100;

  withTransaction(() => {
    db.prepare(
      `UPDATE medicines SET available_quantity = ?, total_quantity = ?, updated_at = ? WHERE id = ? AND user_id = ?`
    ).run(newQty, newTotal, nowIso, medId, userId);

    db.prepare(
      `INSERT INTO medicine_refills (medicine_id, user_id, quantity_added, previous_quantity, new_quantity, notes, refilled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      medId,
      userId,
      added,
      prevQty,
      newQty,
      typeof notes === 'string' ? notes.trim().slice(0, 300) : null,
      nowIso
    );
  });

  const updated = db.prepare(`SELECT * FROM medicines WHERE id = ?`).get(medId) as any;
  const schedules = db
    .prepare(`SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ?`)
    .all(medId) as Array<any>;

  res.json({ medicine: enrichMedicineRow(updated, schedules) });
});

// ==================== DAILY TRACKER & DOSE STATUS ====================

apiRouter.get('/tracker', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const localNow = getUserLocalDateTime(user.timezone);
  const dateParam = typeof req.query.date === 'string' && isValidDate(req.query.date) ? req.query.date : localNow.dateStr;
  const medicineIdParam = req.query.medicineId ? Number(req.query.medicineId) : null;
  const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';

  if (dateParam === localNow.dateStr) {
    syncUserDoses(user.id, dateParam);
  }

  const allForDate = db
    .prepare(
      `SELECT * FROM dose_records
       WHERE user_id = ? AND scheduled_date = ?
       ORDER BY scheduled_time ASC, id ASC`
    )
    .all(user.id, dateParam) as Array<any>;

  let taken = 0;
  let skipped = 0;
  let pending = 0;
  let missed = 0;

  for (const r of allForDate) {
    if (r.status === 'TAKEN') taken++;
    else if (r.status === 'SKIPPED') skipped++;
    else if (r.status === 'PENDING') pending++;
    else if (r.status === 'MISSED') missed++;
  }

  const filtered = allForDate.filter((r) => {
    if (medicineIdParam && Number(r.medicine_id) !== medicineIdParam) return false;
    if (statusParam !== 'ALL' && r.status !== statusParam) return false;
    return true;
  });

  const medicinesList = db
    .prepare(`SELECT id, name FROM medicines WHERE user_id = ? ORDER BY name ASC`)
    .all(user.id) as Array<{ id: number; name: string }>;

  res.json({
    date: dateParam,
    todayDate: localNow.dateStr,
    doses: filtered.map(mapDoseRecord),
    counts: {
      total: allForDate.length,
      taken,
      skipped,
      pending,
      missed,
    },
    adherencePercentage: computeAdherence(taken, allForDate.length),
    medicinesList: medicinesList.map((m) => ({ id: Number(m.id), name: m.name })),
  });
});

apiRouter.post('/doses/:id/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const doseId = Number(req.params.id);
  const { status, reason } = req.body || {};

  if (!Number.isInteger(doseId)) {
    res.status(400).json({ error: 'Invalid dose ID.' });
    return;
  }

  const allowedStatuses = new Set(['PENDING', 'TAKEN', 'SKIPPED', 'MISSED']);
  const nextStatus = typeof status === 'string' ? status.toUpperCase() : '';
  if (!allowedStatuses.has(nextStatus)) {
    res.status(400).json({ error: 'Status must be PENDING, TAKEN, SKIPPED, or MISSED.' });
    return;
  }

  const nowIso = new Date().toISOString();

  const updatedDose = withTransaction(() => {
    const dose = db
      .prepare(`SELECT * FROM dose_records WHERE id = ? AND user_id = ?`)
      .get(doseId, userId) as any;

    if (!dose) {
      return null;
    }

    const prevStatus = dose.status as string;
    const stockDeducted = Number(dose.stock_deducted) === 1;
    const dosageAmount = Number(dose.dosage_amount_snapshot);
    let nextStockDeducted = stockDeducted ? 1 : 0;

    if (nextStatus === 'TAKEN' && !stockDeducted) {
      if (dose.medicine_id) {
        db.prepare(
          `UPDATE medicines
           SET available_quantity = MAX(0, ROUND(available_quantity - ?, 2)), updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(dosageAmount, nowIso, dose.medicine_id, userId);
      }
      nextStockDeducted = 1;
    } else if (nextStatus !== 'TAKEN' && stockDeducted) {
      // Restore stock if user corrects an accidental TAKEN selection
      if (dose.medicine_id) {
        db.prepare(
          `UPDATE medicines
           SET available_quantity = ROUND(available_quantity + ?, 2), updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(dosageAmount, nowIso, dose.medicine_id, userId);
      }
      nextStockDeducted = 0;
    }

    const actualActionAt =
      nextStatus === 'TAKEN' || nextStatus === 'SKIPPED' ? nowIso : null;

    db.prepare(
      `UPDATE dose_records
       SET status = ?, actual_action_at = ?, stock_deducted = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(nextStatus, actualActionAt, nextStockDeducted, nowIso, doseId, userId);

    if (prevStatus !== nextStatus) {
      db.prepare(
        `INSERT INTO dose_status_history (dose_record_id, user_id, previous_status, new_status, changed_at, reason)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        doseId,
        userId,
        prevStatus,
        nextStatus,
        nowIso,
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 200)
          : `User updated status from ${prevStatus} to ${nextStatus}`
      );
    }

    return db.prepare(`SELECT * FROM dose_records WHERE id = ?`).get(doseId);
  });

  if (!updatedDose) {
    res.status(404).json({ error: 'Dose record not found.' });
    return;
  }

  res.json({ dose: mapDoseRecord(updatedDose) });
});

apiRouter.get('/doses/:id/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const doseId = Number(req.params.id);
  if (!Number.isInteger(doseId)) {
    res.status(400).json({ error: 'Invalid dose ID.' });
    return;
  }

  const dose = db.prepare(`SELECT id FROM dose_records WHERE id = ? AND user_id = ?`).get(doseId, userId);
  if (!dose) {
    res.status(404).json({ error: 'Dose record not found.' });
    return;
  }

  const history = db
    .prepare(
      `SELECT * FROM dose_status_history WHERE dose_record_id = ? AND user_id = ? ORDER BY changed_at DESC, id DESC`
    )
    .all(doseId, userId) as Array<any>;

  res.json({
    history: history.map((h) => ({
      id: Number(h.id),
      doseRecordId: Number(h.dose_record_id),
      previousStatus: h.previous_status,
      newStatus: h.new_status,
      changedAt: h.changed_at,
      reason: h.reason || '',
    })),
  });
});

// ==================== MEDICINE HISTORY ====================

apiRouter.get('/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  syncUserDoses(user.id);
  const localNow = getUserLocalDateTime(user.timezone);

  const range = typeof req.query.range === 'string' ? req.query.range : 'weekly';
  const medicineIdParam = req.query.medicineId ? Number(req.query.medicineId) : null;
  const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
  const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let startDate = '1970-01-01';
  if (range === 'daily') startDate = localNow.dateStr;
  else if (range === 'weekly') startDate = addDaysToDateStr(localNow.dateStr, -6);
  else if (range === 'monthly') startDate = addDaysToDateStr(localNow.dateStr, -29);

  const rows = db
    .prepare(
      `SELECT * FROM dose_records
       WHERE user_id = ? AND scheduled_date >= ?
       ORDER BY scheduled_date DESC, scheduled_time DESC, id DESC`
    )
    .all(user.id, startDate) as Array<any>;

  const filtered = rows.filter((r) => {
    if (medicineIdParam && Number(r.medicine_id) !== medicineIdParam) return false;
    if (statusParam !== 'ALL' && r.status !== statusParam) return false;
    if (searchParam && !String(r.medicine_name_snapshot).toLowerCase().includes(searchParam)) return false;
    return true;
  });

  let taken = 0;
  let skipped = 0;
  let missed = 0;
  let pending = 0;
  for (const r of filtered) {
    if (r.status === 'TAKEN') taken++;
    else if (r.status === 'SKIPPED') skipped++;
    else if (r.status === 'MISSED') missed++;
    else if (r.status === 'PENDING') pending++;
  }

  const medicinesList = db
    .prepare(`SELECT id, name FROM medicines WHERE user_id = ? ORDER BY name ASC`)
    .all(user.id) as Array<{ id: number; name: string }>;

  res.json({
    range,
    records: filtered.map(mapDoseRecord),
    summary: {
      total: filtered.length,
      taken,
      skipped,
      missed,
      pending,
      adherencePercentage: computeAdherence(taken, filtered.length),
    },
    medicinesList: medicinesList.map((m) => ({ id: Number(m.id), name: m.name })),
  });
});

// ==================== REFILL TRACKER ====================

apiRouter.get('/refills', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const medRows = db
    .prepare(`SELECT * FROM medicines WHERE user_id = ? ORDER BY is_active DESC, available_quantity ASC`)
    .all(userId) as Array<any>;

  const schedStmt = db.prepare(
    `SELECT id, scheduled_time, slot_label FROM medicine_schedules WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_time ASC`
  );

  const inventory = medRows.map((m) => {
    const enriched = enrichMedicineRow(m, schedStmt.all(m.id, userId) as any);
    return {
      ...enriched,
      alertMessage: enriched.isLowStock
        ? 'Your medicine stock may run out soon. Consider refilling.'
        : null,
    };
  });

  const refillHistory = db
    .prepare(
      `SELECT r.*, m.name as medicine_name, m.dosage_unit
       FROM medicine_refills r
       JOIN medicines m ON m.id = r.medicine_id
       WHERE r.user_id = ?
       ORDER BY r.refilled_at DESC
       LIMIT 50`
    )
    .all(userId) as Array<any>;

  res.json({
    inventory,
    refillHistory: refillHistory.map((r) => ({
      ...mapRefillRow(r),
      medicineName: r.medicine_name,
      dosageUnit: r.dosage_unit,
    })),
  });
});

// ==================== PERSONAL HEALTH RECORDS ====================

apiRouter.get('/health-record', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const row = db.prepare(`SELECT * FROM health_records WHERE user_id = ?`).get(userId) as any;
  res.json({ healthRecord: row ? mapHealthRecord(row) : null });
});

apiRouter.put('/health-record', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const {
    bloodGroup,
    heightCm,
    weightKg,
    allergies,
    medicalConditions,
    emergencyContactName,
    emergencyContactPhone,
    doctorName,
    doctorPhone,
    doctorSpecialty,
    notes,
  } = req.body || {};

  let parsedHeight: number | null = null;
  if (heightCm !== undefined && heightCm !== null && heightCm !== '') {
    const h = Number(heightCm);
    if (!Number.isFinite(h) || h < 30 || h > 300) {
      res.status(400).json({ error: 'Height must be between 30 and 300 cm.' });
      return;
    }
    parsedHeight = Math.round(h * 10) / 10;
  }

  let parsedWeight: number | null = null;
  if (weightKg !== undefined && weightKg !== null && weightKg !== '') {
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w < 1 || w > 500) {
      res.status(400).json({ error: 'Weight must be between 1 and 500 kg.' });
      return;
    }
    parsedWeight = Math.round(w * 10) / 10;
  }

  const nowIso = new Date().toISOString();
  const cleanStr = (v: unknown, max = 400) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

  db.prepare(
    `INSERT INTO health_records (
       user_id, blood_group, height_cm, weight_kg, allergies, medical_conditions,
       emergency_contact_name, emergency_contact_phone, doctor_name, doctor_phone,
       doctor_specialty, notes, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       blood_group = excluded.blood_group,
       height_cm = excluded.height_cm,
       weight_kg = excluded.weight_kg,
       allergies = excluded.allergies,
       medical_conditions = excluded.medical_conditions,
       emergency_contact_name = excluded.emergency_contact_name,
       emergency_contact_phone = excluded.emergency_contact_phone,
       doctor_name = excluded.doctor_name,
       doctor_phone = excluded.doctor_phone,
       doctor_specialty = excluded.doctor_specialty,
       notes = excluded.notes,
       updated_at = excluded.updated_at`
  ).run(
    userId,
    cleanStr(bloodGroup, 10),
    parsedHeight,
    parsedWeight,
    cleanStr(allergies, 600),
    cleanStr(medicalConditions, 600),
    cleanStr(emergencyContactName, 120),
    cleanStr(emergencyContactPhone, 40),
    cleanStr(doctorName, 120),
    cleanStr(doctorPhone, 40),
    cleanStr(doctorSpecialty, 100),
    cleanStr(notes, 1000),
    nowIso
  );

  const row = db.prepare(`SELECT * FROM health_records WHERE user_id = ?`).get(userId) as any;
  res.json({ healthRecord: mapHealthRecord(row) });
});

apiRouter.delete('/health-record', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  db.prepare(`DELETE FROM health_records WHERE user_id = ?`).run(userId);
  res.json({ ok: true });
});

// ==================== REPORTS & ANALYTICS ====================

apiRouter.get('/reports', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  syncUserDoses(user.id);
  const localNow = getUserLocalDateTime(user.timezone);

  const weekStart = addDaysToDateStr(localNow.dateStr, -6);
  const monthStart = addDaysToDateStr(localNow.dateStr, -29);
  const chartStart = addDaysToDateStr(localNow.dateStr, -13);

  const getWindowStats = (startDate: string) => {
    const row = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status = 'TAKEN' THEN 1 ELSE 0 END) as taken,
           SUM(CASE WHEN status = 'SKIPPED' THEN 1 ELSE 0 END) as skipped,
           SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) as missed,
           SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending
         FROM dose_records
         WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?`
      )
      .get(user.id, startDate, localNow.dateStr) as any;

    const total = Number(row.total || 0);
    const taken = Number(row.taken || 0);
    const skipped = Number(row.skipped || 0);
    const missed = Number(row.missed || 0);
    const pending = Number(row.pending || 0);

    return {
      total,
      taken,
      skipped,
      missed,
      pending,
      adherencePercentage: computeAdherence(taken, total),
    };
  };

  const daily = getWindowStats(localNow.dateStr);
  const weekly = getWindowStats(weekStart);
  const monthly = getWindowStats(monthStart);

  // 14-day daily chart series
  const dailyRows = db
    .prepare(
      `SELECT
         scheduled_date,
         COUNT(*) as total,
         SUM(CASE WHEN status = 'TAKEN' THEN 1 ELSE 0 END) as taken,
         SUM(CASE WHEN status = 'SKIPPED' THEN 1 ELSE 0 END) as skipped,
         SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) as missed,
         SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending
       FROM dose_records
       WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?
       GROUP BY scheduled_date
       ORDER BY scheduled_date ASC`
    )
    .all(user.id, chartStart, localNow.dateStr) as Array<any>;

  const dayMap = new Map(dailyRows.map((r) => [r.scheduled_date, r]));
  const dailySeries = [];
  for (let i = 13; i >= 0; i--) {
    const dateStr = addDaysToDateStr(localNow.dateStr, -i);
    const r = dayMap.get(dateStr);
    const total = r ? Number(r.total || 0) : 0;
    const taken = r ? Number(r.taken || 0) : 0;
    dailySeries.push({
      date: dateStr,
      total,
      taken,
      skipped: r ? Number(r.skipped || 0) : 0,
      missed: r ? Number(r.missed || 0) : 0,
      pending: r ? Number(r.pending || 0) : 0,
      adherencePercentage: computeAdherence(taken, total),
    });
  }

  // Medicine-wise consumption breakdown (last 30 days)
  const medBreakdown = db
    .prepare(
      `SELECT
         medicine_name_snapshot as medicine_name,
         dosage_label_snapshot as dosage_label,
         COUNT(*) as total,
         SUM(CASE WHEN status = 'TAKEN' THEN 1 ELSE 0 END) as taken,
         SUM(CASE WHEN status = 'SKIPPED' THEN 1 ELSE 0 END) as skipped,
         SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) as missed,
         SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending
       FROM dose_records
       WHERE user_id = ? AND scheduled_date >= ?
       GROUP BY medicine_name_snapshot, dosage_label_snapshot
       ORDER BY total DESC, medicine_name_snapshot ASC`
    )
    .all(user.id, monthStart) as Array<any>;

  res.json({
    daily,
    weekly,
    monthly,
    dailySeries,
    medicineBreakdown: medBreakdown.map((m) => ({
      medicineName: m.medicine_name,
      dosageLabel: m.dosage_label,
      total: Number(m.total || 0),
      taken: Number(m.taken || 0),
      skipped: Number(m.skipped || 0),
      missed: Number(m.missed || 0),
      pending: Number(m.pending || 0),
      adherencePercentage: computeAdherence(Number(m.taken || 0), Number(m.total || 0)),
    })),
  });
});

// ==================== OPTIONAL STARTER REGIMEN ====================

apiRouter.post('/starter-regimen', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const existing = db.prepare(`SELECT COUNT(*) as cnt FROM medicines WHERE user_id = ?`).get(user.id) as { cnt: number };
  if (Number(existing.cnt) > 0) {
    res.status(400).json({ error: 'Starter regimen can only be loaded when your medicine list is empty.' });
    return;
  }

  const localNow = getUserLocalDateTime(user.timezone);
  const nowMins = localNow.minutesOfDay;
  const formatMins = (m: number) => {
    const clamped = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
  };

  // Schedule one due right around now (-10 mins) and one upcoming (+90 mins) so reminders are immediately testable
  const dueTime = formatMins(Math.max(0, nowMins - 10));
  const upcomingTime = formatMins(Math.min(1430, nowMins + 90));
  const nowIso = new Date().toISOString();

  withTransaction(() => {
    const insertMed = db.prepare(
      `INSERT INTO medicines (
         user_id, name, medicine_type, dosage_amount, dosage_unit, dosage_label,
         frequency, days_of_week, start_date, end_date,
         total_quantity, available_quantity, low_stock_threshold,
         instructions, notes, is_active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    );
    const insertSched = db.prepare(
      `INSERT INTO medicine_schedules (medicine_id, user_id, scheduled_time, slot_label) VALUES (?, ?, ?, ?)`
    );

    const m1 = Number(
      insertMed.run(
        user.id,
        'Paracetamol 500mg',
        'Tablet',
        1,
        'tablet',
        '1 tablet',
        'TWICE_DAILY',
        null,
        localNow.dateStr,
        null,
        20,
        5,
        6,
        'After food',
        'For fever or mild headache relief',
        nowIso,
        nowIso
      ).lastInsertRowid
    );
    insertSched.run(m1, user.id, dueTime, 'Current Slot');
    insertSched.run(m1, user.id, upcomingTime, 'Next Slot');

    const m2 = Number(
      insertMed.run(
        user.id,
        'Vitamin D3',
        'Capsule',
        1,
        'capsule',
        '1 capsule',
        'ONCE_DAILY',
        null,
        localNow.dateStr,
        null,
        30,
        24,
        5,
        'With food',
        'Daily bone & immune supplement',
        nowIso,
        nowIso
      ).lastInsertRowid
    );
    insertSched.run(m2, user.id, upcomingTime, 'Daily Dose');

    const m3 = Number(
      insertMed.run(
        user.id,
        'Amoxicillin Syrup',
        'Syrup',
        5,
        'ml',
        '5 ml',
        'ONCE_DAILY',
        null,
        localNow.dateStr,
        addDaysToDateStr(localNow.dateStr, 7),
        100,
        65,
        15,
        'After food',
        'Complete full 7-day course as prescribed',
        nowIso,
        nowIso
      ).lastInsertRowid
    );
    insertSched.run(m3, user.id, '21:00', 'Night');
  });

  syncUserDoses(user.id);
  res.status(201).json({ ok: true });
});

// ==================== MAPPERS ====================

function mapDoseRecord(r: any) {
  return {
    id: Number(r.id),
    medicineId: r.medicine_id !== null ? Number(r.medicine_id) : null,
    scheduleId: r.schedule_id !== null ? Number(r.schedule_id) : null,
    medicineName: r.medicine_name_snapshot,
    medicineType: r.medicine_type_snapshot,
    dosageLabel: r.dosage_label_snapshot,
    dosageAmount: Number(r.dosage_amount_snapshot),
    dosageUnit: r.dosage_unit_snapshot,
    instructions: r.instructions_snapshot,
    scheduledDate: r.scheduled_date,
    scheduledTime: r.scheduled_time,
    status: r.status as 'PENDING' | 'TAKEN' | 'SKIPPED' | 'MISSED',
    actualActionAt: r.actual_action_at,
    stockDeducted: Number(r.stock_deducted) === 1,
    notes: r.notes || '',
  };
}

function mapRefillRow(r: any) {
  return {
    id: Number(r.id),
    medicineId: Number(r.medicine_id),
    quantityAdded: Number(r.quantity_added),
    previousQuantity: Number(r.previous_quantity),
    newQuantity: Number(r.new_quantity),
    notes: r.notes || '',
    refilledAt: r.refilled_at,
  };
}

function mapHealthRecord(r: any) {
  return {
    id: Number(r.id),
    bloodGroup: r.blood_group || '',
    heightCm: r.height_cm !== null ? Number(r.height_cm) : null,
    weightKg: r.weight_kg !== null ? Number(r.weight_kg) : null,
    allergies: r.allergies || '',
    medicalConditions: r.medical_conditions || '',
    emergencyContactName: r.emergency_contact_name || '',
    emergencyContactPhone: r.emergency_contact_phone || '',
    doctorName: r.doctor_name || '',
    doctorPhone: r.doctor_phone || '',
    doctorSpecialty: r.doctor_specialty || '',
    notes: r.notes || '',
    updatedAt: r.updated_at,
  };
}

import { db, withTransaction } from './db.ts';

export interface LocalDateTimeInfo {
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:MM
  minutesOfDay: number;
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  timezone: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function sanitizeTimezone(tz: string | null | undefined): string {
  if (!tz || typeof tz !== 'string') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'UTC';
  }
}

export function getUserLocalDateTime(timezone: string, referenceDate: Date = new Date()): LocalDateTimeInfo {
  const safeTz = sanitizeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(referenceDate);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year || '2026';
  const month = map.month || '01';
  const day = map.day || '01';
  let hour = parseInt(map.hour || '0', 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(map.minute || '0', 10);
  const dayOfWeek = WEEKDAY_MAP[map.weekday || 'Sun'] ?? 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutesOfDay: hour * 60 + minute,
    dayOfWeek,
    timezone: safeTz,
  };
}

export function parseTimeToMinutes(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  return h * 60 + m;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function shouldMedicineRunOnDate(
  frequency: string,
  daysOfWeekJson: string | null,
  startDate: string,
  endDate: string | null,
  targetDate: string
): boolean {
  if (targetDate < startDate) return false;
  if (endDate && targetDate > endDate) return false;

  if (frequency === 'WEEKLY') {
    const targetDow = getDayOfWeekFromDateStr(targetDate);
    if (daysOfWeekJson) {
      try {
        const parsed = JSON.parse(daysOfWeekJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(Number).includes(targetDow);
        }
      } catch {
        // fallback to start_date day of week
      }
    }
    return getDayOfWeekFromDateStr(startDate) === targetDow;
  }

  return true;
}

export function syncUserDoses(userId: number, targetDate?: string): void {
  const userRow = db
    .prepare(`SELECT id, timezone, grace_period_minutes FROM users WHERE id = ?`)
    .get(userId) as { id: number; timezone: string; grace_period_minutes: number } | undefined;

  if (!userRow) return;

  const localNow = getUserLocalDateTime(userRow.timezone);
  const effectiveDate = targetDate || localNow.dateStr;
  const graceMinutes = Number(userRow.grace_period_minutes || 60);
  const nowIso = new Date().toISOString();

  const activeMedicines = db
    .prepare(
      `SELECT id, name, medicine_type, dosage_amount, dosage_unit, dosage_label, frequency, days_of_week, start_date, end_date, instructions
       FROM medicines
       WHERE user_id = ? AND is_active = 1`
    )
    .all(userId) as Array<{
    id: number;
    name: string;
    medicine_type: string;
    dosage_amount: number;
    dosage_unit: string;
    dosage_label: string;
    frequency: string;
    days_of_week: string | null;
    start_date: string;
    end_date: string | null;
    instructions: string;
  }>;

  const schedulesStmt = db.prepare(
    `SELECT id, scheduled_time FROM medicine_schedules WHERE medicine_id = ? AND user_id = ? ORDER BY scheduled_time ASC`
  );

  const insertDoseStmt = db.prepare(
    `INSERT OR IGNORE INTO dose_records (
       user_id, medicine_id, schedule_id,
       medicine_name_snapshot, medicine_type_snapshot, dosage_label_snapshot,
       dosage_amount_snapshot, dosage_unit_snapshot, instructions_snapshot,
       scheduled_date, scheduled_time, status, stock_deducted, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?)`
  );

  withTransaction(() => {
    // Only auto-generate doses for dates up to today (do not pre-generate far future dates unnecessarily)
    if (effectiveDate <= localNow.dateStr) {
      for (const med of activeMedicines) {
        if (!shouldMedicineRunOnDate(med.frequency, med.days_of_week, med.start_date, med.end_date, effectiveDate)) {
          continue;
        }
        const schedules = schedulesStmt.all(med.id, userId) as Array<{ id: number; scheduled_time: string }>;
        for (const sched of schedules) {
          insertDoseStmt.run(
            userId,
            med.id,
            sched.id,
            med.name,
            med.medicine_type,
            med.dosage_label,
            med.dosage_amount,
            med.dosage_unit,
            med.instructions,
            effectiveDate,
            sched.scheduled_time,
            nowIso,
            nowIso
          );
        }
      }
    }

    // Mark overdue PENDING doses as MISSED after grace period
    const pendingDoses = db
      .prepare(
        `SELECT id, scheduled_date, scheduled_time
         FROM dose_records
         WHERE user_id = ? AND status = 'PENDING' AND scheduled_date <= ?`
      )
      .all(userId, localNow.dateStr) as Array<{ id: number; scheduled_date: string; scheduled_time: string }>;

    const markMissedStmt = db.prepare(
      `UPDATE dose_records SET status = 'MISSED', updated_at = ? WHERE id = ? AND status = 'PENDING'`
    );
    const insertHistoryStmt = db.prepare(
      `INSERT INTO dose_status_history (dose_record_id, user_id, previous_status, new_status, changed_at, reason)
       VALUES (?, ?, 'PENDING', 'MISSED', ?, ?)`
    );

    for (const dose of pendingDoses) {
      const scheduledMinutes = parseTimeToMinutes(dose.scheduled_time);
      const isPastDay = dose.scheduled_date < localNow.dateStr;
      const isPastGraceToday =
        dose.scheduled_date === localNow.dateStr && localNow.minutesOfDay - scheduledMinutes > graceMinutes;

      if (isPastDay || isPastGraceToday) {
        const res = markMissedStmt.run(nowIso, dose.id);
        if (res.changes > 0) {
          insertHistoryStmt.run(
            dose.id,
            userId,
            nowIso,
            `Automatically marked as missed after ${graceMinutes}-minute grace period`
          );
        }
      }
    }
  });
}

export function runSchedulerCycleForAllUsers(): void {
  const users = db.prepare(`SELECT id FROM users`).all() as Array<{ id: number }>;
  for (const user of users) {
    try {
      syncUserDoses(Number(user.id));
    } catch (err) {
      console.error(`[MedCare Scheduler] Failed sync for user ${user.id}:`, err);
    }
  }
}

let schedulerHandle: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(): void {
  runSchedulerCycleForAllUsers();
  if (schedulerHandle) clearInterval(schedulerHandle);
  schedulerHandle = setInterval(() => {
    runSchedulerCycleForAllUsers();
  }, 30_000);
}

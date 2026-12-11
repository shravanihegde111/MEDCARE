import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dataDir = path.resolve(process.cwd(), 'data');
try {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.accessSync(dataDir, fs.constants.W_OK);
} catch {
  dataDir = path.join(os.tmpdir(), 'medcare-data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

const dbPath = path.join(dataDir, 'medcare.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    age INTEGER,
    gender TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    grace_period_minutes INTEGER NOT NULL DEFAULT 60,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    remember_me INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    medicine_type TEXT NOT NULL,
    dosage_amount REAL NOT NULL,
    dosage_unit TEXT NOT NULL,
    dosage_label TEXT NOT NULL,
    frequency TEXT NOT NULL,
    days_of_week TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT,
    total_quantity REAL NOT NULL,
    available_quantity REAL NOT NULL,
    low_stock_threshold REAL NOT NULL DEFAULT 5,
    instructions TEXT NOT NULL,
    notes TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS medicine_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medicine_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    scheduled_time TEXT NOT NULL,
    slot_label TEXT,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS dose_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    medicine_id INTEGER,
    schedule_id INTEGER,
    medicine_name_snapshot TEXT NOT NULL,
    medicine_type_snapshot TEXT NOT NULL,
    dosage_label_snapshot TEXT NOT NULL,
    dosage_amount_snapshot REAL NOT NULL,
    dosage_unit_snapshot TEXT NOT NULL,
    instructions_snapshot TEXT NOT NULL,
    scheduled_date TEXT NOT NULL,
    scheduled_time TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('PENDING', 'TAKEN', 'SKIPPED', 'MISSED')),
    actual_action_at TEXT,
    stock_deducted INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE SET NULL,
    FOREIGN KEY (schedule_id) REFERENCES medicine_schedules(id) ON DELETE SET NULL,
    UNIQUE(user_id, medicine_id, scheduled_date, scheduled_time)
  );

  CREATE TABLE IF NOT EXISTS dose_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dose_record_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    changed_at TEXT NOT NULL,
    reason TEXT,
    FOREIGN KEY (dose_record_id) REFERENCES dose_records(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS medicine_refills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medicine_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    quantity_added REAL NOT NULL,
    previous_quantity REAL NOT NULL,
    new_quantity REAL NOT NULL,
    notes TEXT,
    refilled_at TEXT NOT NULL,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS health_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    blood_group TEXT,
    height_cm REAL,
    weight_kg REAL,
    allergies TEXT,
    medical_conditions TEXT,
    emergency_contact_name TEXT,
    emergency_contact_phone TEXT,
    doctor_name TEXT,
    doctor_phone TEXT,
    doctor_specialty TEXT,
    notes TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_medicines_user_active ON medicines(user_id, is_active);
  CREATE INDEX IF NOT EXISTS idx_schedules_medicine ON medicine_schedules(medicine_id);
  CREATE INDEX IF NOT EXISTS idx_doses_user_date ON dose_records(user_id, scheduled_date);
  CREATE INDEX IF NOT EXISTS idx_doses_user_status ON dose_records(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_refills_user ON medicine_refills(user_id, refilled_at);
  CREATE INDEX IF NOT EXISTS idx_dose_history_dose ON dose_status_history(dose_record_id);
`);

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if transaction already closed
    }
    throw err;
  }
}

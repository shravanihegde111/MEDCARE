export type NavSection =
  | 'dashboard'
  | 'medicines'
  | 'add-medicine'
  | 'reminders'
  | 'tracker'
  | 'history'
  | 'refills'
  | 'health-records'
  | 'reports'
  | 'profile';

export type DoseStatus = 'PENDING' | 'TAKEN' | 'SKIPPED' | 'MISSED';

export interface User {
  id: number;
  fullName: string;
  email: string;
  age: number | null;
  gender: string | null;
  timezone: string;
  gracePeriodMinutes: number;
  createdAt: string;
}

export interface MedicineSchedule {
  id?: number;
  scheduledTime: string;
  slotLabel: string;
}

export interface Medicine {
  id: number;
  name: string;
  medicineType: string;
  dosageAmount: number;
  dosageUnit: string;
  dosageLabel: string;
  frequency: string;
  daysOfWeek: number[];
  startDate: string;
  endDate: string | null;
  totalQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number;
  instructions: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  schedules: MedicineSchedule[];
  dailyUsage: number;
  estimatedRemainingDoses: number;
  estimatedDaysRemaining: number | null;
  isLowStock: boolean;
  alertMessage?: string | null;
}

export interface DoseRecord {
  id: number;
  medicineId: number | null;
  scheduleId: number | null;
  medicineName: string;
  medicineType: string;
  dosageLabel: string;
  dosageAmount: number;
  dosageUnit: string;
  instructions: string;
  scheduledDate: string;
  scheduledTime: string;
  status: DoseStatus;
  actualActionAt: string | null;
  stockDeducted: boolean;
  notes: string;
}

export interface DoseStatusHistoryEntry {
  id: number;
  doseRecordId: number;
  previousStatus: string | null;
  newStatus: string;
  changedAt: string;
  reason: string;
}

export interface RefillLog {
  id: number;
  medicineId: number;
  medicineName?: string;
  dosageUnit?: string;
  quantityAdded: number;
  previousQuantity: number;
  newQuantity: number;
  notes: string;
  refilledAt: string;
}

export interface LocalDateTimeInfo {
  dateStr: string;
  timeStr: string;
  minutesOfDay: number;
  dayOfWeek: number;
  timezone: string;
}

export interface DashboardData {
  localDateTime: LocalDateTimeInfo;
  stats: {
    activeMedicines: number;
    totalMedicines: number;
    scheduledToday: number;
    takenToday: number;
    pendingToday: number;
    skippedToday: number;
    missedToday: number;
    adherenceToday: number;
    overallAdherence: number;
  };
  dueReminders: DoseRecord[];
  upcomingReminders: DoseRecord[];
  missedTodayList: DoseRecord[];
  lowStockAlerts: Medicine[];
}

export interface HealthRecord {
  id: number;
  bloodGroup: string;
  heightCm: number | null;
  weightKg: number | null;
  allergies: string;
  medicalConditions: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  doctorName: string;
  doctorPhone: string;
  doctorSpecialty: string;
  notes: string;
  updatedAt: string;
}

export interface ReportWindowStats {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
  adherencePercentage: number;
}

export interface ReportsData {
  daily: ReportWindowStats;
  weekly: ReportWindowStats;
  monthly: ReportWindowStats;
  dailySeries: Array<{
    date: string;
    total: number;
    taken: number;
    skipped: number;
    missed: number;
    pending: number;
    adherencePercentage: number;
  }>;
  medicineBreakdown: Array<{
    medicineName: string;
    dosageLabel: string;
    total: number;
    taken: number;
    skipped: number;
    missed: number;
    pending: number;
    adherencePercentage: number;
  }>;
}

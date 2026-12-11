package com.meditrack.service;

import com.meditrack.dto.MedicineAdherenceView;
import com.meditrack.exception.ResourceNotFoundException;
import com.meditrack.model.*;
import com.meditrack.repository.DoseLogRepository;
import com.meditrack.repository.MedicineRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;

@Service
public class DoseLogService {

    private final DoseLogRepository doseLogRepository;
    private final MedicineRepository medicineRepository;
    private final ReminderEmailService reminderEmailService;

    @Value("${meditrack.reminder.grace-period-minutes:120}")
    private int gracePeriodMinutes;

    public DoseLogService(
        DoseLogRepository doseLogRepository,
        MedicineRepository medicineRepository,
        ReminderEmailService reminderEmailService
    ) {
        this.doseLogRepository = doseLogRepository;
        this.medicineRepository = medicineRepository;
        this.reminderEmailService = reminderEmailService;
    }

    /**
     * Generates today's PENDING DoseLog records for all active medicines and updates due/missed states.
     */
    @Transactional
    public void runScheduledCycle() {
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        List<Medicine> activeMedicines = medicineRepository.findByActiveTrueAndStartDateLessThanEqual(today);
        for (Medicine med : activeMedicines) {
            if (med.getEndDate() != null && today.isAfter(med.getEndDate())) {
                continue;
            }
            for (MedicineTiming timing : med.getTimings()) {
                boolean exists = doseLogRepository.existsByMedicineIdAndDoseDateAndDoseTime(
                    med.getId(), today, timing.getDoseTime()
                );
                if (!exists) {
                    DoseLog log = new DoseLog();
                    log.setMedicine(med);
                    log.setUser(med.getUser());
                    log.setDoseDate(today);
                    log.setDoseTime(timing.getDoseTime());
                    log.setStatus(DoseStatus.PENDING);
                    doseLogRepository.save(log);
                }
            }
        }

        // Evaluate all PENDING doses up to today for due reminders and grace-period MISSED status
        List<DoseLog> pendingLogs = doseLogRepository.findByStatusAndDoseDateLessThanEqual(DoseStatus.PENDING, today);
        for (DoseLog dose : pendingLogs) {
            LocalDateTime scheduledAt = LocalDateTime.of(dose.getDoseDate(), dose.getDoseTime());
            if (!scheduledAt.isAfter(now)) {
                if (!dose.isDueNotified()) {
                    dose.setDueNotified(true);
                }
                if (!dose.isEmailSent() && dose.getDoseDate().equals(today)) {
                    boolean sent = reminderEmailService.sendDoseReminderEmail(dose);
                    if (sent) {
                        dose.setEmailSent(true);
                    }
                }
                if (scheduledAt.plusMinutes(gracePeriodMinutes).isBefore(now)) {
                    dose.setStatus(DoseStatus.MISSED);
                }
                doseLogRepository.save(dose);
            }
        }
    }

    @Transactional
    public void syncUserDosesForToday(Long userId) {
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        List<Medicine> activeMedicines = medicineRepository.findByUserIdAndActiveTrueAndStartDateLessThanEqual(userId, today);
        for (Medicine med : activeMedicines) {
            if (med.getEndDate() != null && today.isAfter(med.getEndDate())) {
                continue;
            }
            for (MedicineTiming timing : med.getTimings()) {
                boolean exists = doseLogRepository.existsByMedicineIdAndDoseDateAndDoseTime(
                    med.getId(), today, timing.getDoseTime()
                );
                if (!exists) {
                    DoseLog log = new DoseLog();
                    log.setMedicine(med);
                    log.setUser(med.getUser());
                    log.setDoseDate(today);
                    log.setDoseTime(timing.getDoseTime());
                    log.setStatus(DoseStatus.PENDING);
                    LocalDateTime scheduledAt = LocalDateTime.of(today, timing.getDoseTime());
                    if (!scheduledAt.isAfter(now)) {
                        log.setDueNotified(true);
                        if (scheduledAt.plusMinutes(gracePeriodMinutes).isBefore(now)) {
                            log.setStatus(DoseStatus.MISSED);
                        }
                    }
                    doseLogRepository.save(log);
                }
            }
        }
    }

    @Transactional(readOnly = true)
    public List<DoseLog> getTodayDoses(Long userId) {
        return doseLogRepository.findByUserIdAndDoseDateOrderByDoseTimeAsc(userId, LocalDate.now());
    }

    @Transactional(readOnly = true)
    public List<DoseLog> getDueNowDoses(List<DoseLog> todayDoses) {
        LocalTime now = LocalTime.now();
        return todayDoses.stream()
            .filter(d -> d.getStatus() == DoseStatus.PENDING && !d.getDoseTime().isAfter(now))
            .toList();
    }

    /**
     * Marks a dose as TAKEN or SKIPPED and updates medicine stock safely inside a transaction.
     * Prevents duplicate stock deductions via the stockDeducted flag.
     */
    @Transactional
    public void updateDoseStatus(Long doseLogId, Long userId, DoseStatus newStatus) {
        if (newStatus != DoseStatus.TAKEN && newStatus != DoseStatus.SKIPPED) {
            throw new IllegalArgumentException("Dose status can only be set to TAKEN or SKIPPED.");
        }

        DoseLog dose = doseLogRepository.findByIdAndUserId(doseLogId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Dose log entry not found."));

        Medicine medicine = dose.getMedicine();

        if (newStatus == DoseStatus.TAKEN && !dose.isStockDeducted()) {
            medicine.setStockQuantity(Math.max(0, medicine.getStockQuantity() - 1));
            medicineRepository.save(medicine);
            dose.setStockDeducted(true);
        } else if (newStatus == DoseStatus.SKIPPED && dose.isStockDeducted()) {
            // Restore stock if user corrects a previously TAKEN dose to SKIPPED
            medicine.setStockQuantity(medicine.getStockQuantity() + 1);
            medicineRepository.save(medicine);
            dose.setStockDeducted(false);
        }

        dose.setStatus(newStatus);
        dose.setActionTimestamp(LocalDateTime.now());
        doseLogRepository.save(dose);
    }

    @Transactional(readOnly = true)
    public List<DoseLog> getFilteredHistory(Long userId, LocalDate fromDate, LocalDate toDate, Long medicineId) {
        return doseLogRepository.findFilteredHistory(userId, fromDate, toDate, medicineId);
    }

    public double calculateAdherencePercentage(List<DoseLog> logs) {
        if (logs == null || logs.isEmpty()) {
            return 0.0;
        }
        long taken = logs.stream().filter(d -> d.getStatus() == DoseStatus.TAKEN).count();
        return Math.round(((double) taken / logs.size()) * 1000.0) / 10.0;
    }

    @Transactional(readOnly = true)
    public List<MedicineAdherenceView> getMedicineAdherenceSummary(Long userId, List<DoseLog> filteredLogs) {
        Map<Long, List<DoseLog>> grouped = new LinkedHashMap<>();
        for (DoseLog log : filteredLogs) {
            grouped.computeIfAbsent(log.getMedicine().getId(), k -> new ArrayList<>()).add(log);
        }

        List<MedicineAdherenceView> result = new ArrayList<>();
        for (List<DoseLog> medLogs : grouped.values()) {
            Medicine med = medLogs.get(0).getMedicine();
            long total = medLogs.size();
            long taken = medLogs.stream().filter(d -> d.getStatus() == DoseStatus.TAKEN).count();
            long skipped = medLogs.stream().filter(d -> d.getStatus() == DoseStatus.SKIPPED).count();
            long missed = medLogs.stream().filter(d -> d.getStatus() == DoseStatus.MISSED).count();
            double adherence = total > 0 ? Math.round(((double) taken / total) * 1000.0) / 10.0 : 0.0;

            result.add(new MedicineAdherenceView(
                med.getName(),
                med.getDosage(),
                total,
                taken,
                skipped,
                missed,
                adherence
            ));
        }
        return result;
    }
}

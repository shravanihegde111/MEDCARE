package com.meditrack.controller;

import com.meditrack.dto.RefillStatusView;
import com.meditrack.model.DoseLog;
import com.meditrack.model.DoseStatus;
import com.meditrack.model.HealthRecord;
import com.meditrack.model.User;
import com.meditrack.security.CustomUserDetails;
import com.meditrack.service.DoseLogService;
import com.meditrack.service.HealthRecordService;
import com.meditrack.service.MedicineService;
import com.meditrack.service.UserService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Controller
public class DashboardController {

    private final UserService userService;
    private final MedicineService medicineService;
    private final DoseLogService doseLogService;
    private final HealthRecordService healthRecordService;

    public DashboardController(
        UserService userService,
        MedicineService medicineService,
        DoseLogService doseLogService,
        HealthRecordService healthRecordService
    ) {
        this.userService = userService;
        this.medicineService = medicineService;
        this.doseLogService = doseLogService;
        this.healthRecordService = healthRecordService;
    }

    @GetMapping("/dashboard")
    public String dashboard(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        User user = userService.getCurrentUser(principal);
        doseLogService.syncUserDosesForToday(user.getId());

        List<DoseLog> todayDoses = doseLogService.getTodayDoses(user.getId());
        List<DoseLog> dueNowDoses = doseLogService.getDueNowDoses(todayDoses);

        long takenCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.TAKEN).count();
        long pendingCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.PENDING).count();
        long missedCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.MISSED).count();
        double todayAdherence = doseLogService.calculateAdherencePercentage(todayDoses);

        List<DoseLog> allLogs = doseLogService.getFilteredHistory(user.getId(), null, null, null);
        double overallAdherence = doseLogService.calculateAdherencePercentage(allLogs);

        long activeMedicinesCount = medicineService.countActiveMedicines(user.getId());
        List<RefillStatusView> upcomingRefills = medicineService.getRefillStatusesSortedByUrgency(user.getId());
        List<HealthRecord> latestHealthRecords = healthRecordService.getLatestForUser(user.getId());

        model.addAttribute("activeNav", "dashboard");
        model.addAttribute("user", user);
        model.addAttribute("todayDate", LocalDate.now());
        model.addAttribute("currentTime", LocalTime.now());
        model.addAttribute("todayDoses", todayDoses);
        model.addAttribute("dueNowDoses", dueNowDoses);
        model.addAttribute("takenCount", takenCount);
        model.addAttribute("pendingCount", pendingCount);
        model.addAttribute("missedCount", missedCount);
        model.addAttribute("todayAdherence", todayAdherence);
        model.addAttribute("overallAdherence", overallAdherence);
        model.addAttribute("activeMedicinesCount", activeMedicinesCount);
        model.addAttribute("upcomingRefills", upcomingRefills);
        model.addAttribute("latestHealthRecords", latestHealthRecords);

        return "dashboard";
    }
}

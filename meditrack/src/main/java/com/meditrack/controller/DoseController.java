package com.meditrack.controller;

import com.meditrack.dto.MedicineAdherenceView;
import com.meditrack.model.DoseLog;
import com.meditrack.model.DoseStatus;
import com.meditrack.security.CustomUserDetails;
import com.meditrack.service.DoseLogService;
import com.meditrack.service.MedicineService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import java.time.LocalDate;
import java.util.List;

@Controller
public class DoseController {

    private final DoseLogService doseLogService;
    private final MedicineService medicineService;

    public DoseController(DoseLogService doseLogService, MedicineService medicineService) {
        this.doseLogService = doseLogService;
        this.medicineService = medicineService;
    }

    @GetMapping("/doses/today")
    public String todayDoses(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        doseLogService.syncUserDosesForToday(principal.getUserId());
        List<DoseLog> todayDoses = doseLogService.getTodayDoses(principal.getUserId());
        List<DoseLog> dueNowDoses = doseLogService.getDueNowDoses(todayDoses);

        long takenCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.TAKEN).count();
        long pendingCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.PENDING).count();
        long skippedCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.SKIPPED).count();
        long missedCount = todayDoses.stream().filter(d -> d.getStatus() == DoseStatus.MISSED).count();

        model.addAttribute("activeNav", "today");
        model.addAttribute("todayDate", LocalDate.now());
        model.addAttribute("todayDoses", todayDoses);
        model.addAttribute("dueNowDoses", dueNowDoses);
        model.addAttribute("takenCount", takenCount);
        model.addAttribute("pendingCount", pendingCount);
        model.addAttribute("skippedCount", skippedCount);
        model.addAttribute("missedCount", missedCount);
        model.addAttribute("todayAdherence", doseLogService.calculateAdherencePercentage(todayDoses));
        return "doses-today";
    }

    @PostMapping("/doses/{id}/status")
    public String updateDoseStatus(
        @PathVariable Long id,
        @RequestParam("status") DoseStatus status,
        @RequestParam(value = "redirectTo", defaultValue = "/doses/today") String redirectTo,
        @AuthenticationPrincipal CustomUserDetails principal,
        RedirectAttributes redirectAttributes
    ) {
        doseLogService.updateDoseStatus(id, principal.getUserId(), status);
        redirectAttributes.addFlashAttribute("successMessage", "Dose marked as " + status.name() + ".");

        // Whitelist allowed redirect destinations to prevent open redirects
        if ("/dashboard".equals(redirectTo)) {
            return "redirect:/dashboard";
        }
        return "redirect:/doses/today";
    }

    @GetMapping("/history")
    public String history(
        @RequestParam(value = "fromDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
        @RequestParam(value = "toDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
        @RequestParam(value = "medicineId", required = false) Long medicineId,
        @AuthenticationPrincipal CustomUserDetails principal,
        Model model
    ) {
        Long userId = principal.getUserId();
        doseLogService.syncUserDosesForToday(userId);

        List<DoseLog> historyLogs = doseLogService.getFilteredHistory(userId, fromDate, toDate, medicineId);
        double overallAdherence = doseLogService.calculateAdherencePercentage(historyLogs);
        List<MedicineAdherenceView> perMedicineSummary = doseLogService.getMedicineAdherenceSummary(userId, historyLogs);

        model.addAttribute("activeNav", "history");
        model.addAttribute("historyLogs", historyLogs);
        model.addAttribute("overallAdherence", overallAdherence);
        model.addAttribute("perMedicineSummary", perMedicineSummary);
        model.addAttribute("medicines", medicineService.getUserMedicines(userId));
        model.addAttribute("fromDate", fromDate);
        model.addAttribute("toDate", toDate);
        model.addAttribute("selectedMedicineId", medicineId);
        return "history";
    }
}

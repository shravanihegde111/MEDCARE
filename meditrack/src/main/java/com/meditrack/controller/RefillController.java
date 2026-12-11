package com.meditrack.controller;

import com.meditrack.dto.RefillStatusView;
import com.meditrack.security.CustomUserDetails;
import com.meditrack.service.MedicineService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import java.util.List;

@Controller
@RequestMapping("/refills")
public class RefillController {

    private final MedicineService medicineService;

    public RefillController(MedicineService medicineService) {
        this.medicineService = medicineService;
    }

    @GetMapping
    public String refillsPage(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        List<RefillStatusView> refillList = medicineService.getRefillStatusesSortedByUrgency(principal.getUserId());
        long urgentCount = refillList.stream().filter(RefillStatusView::isRefillSoon).count();

        model.addAttribute("activeNav", "refills");
        model.addAttribute("refillList", refillList);
        model.addAttribute("urgentCount", urgentCount);
        return "refills";
    }

    @PostMapping("/{id}/refill")
    public String markAsRefilled(
        @PathVariable Long id,
        @RequestParam(value = "addedStock", defaultValue = "30") int addedStock,
        @AuthenticationPrincipal CustomUserDetails principal,
        RedirectAttributes redirectAttributes
    ) {
        try {
            medicineService.markAsRefilled(id, principal.getUserId(), addedStock);
            redirectAttributes.addFlashAttribute("successMessage", "Stock refilled by +" + addedStock + " units.");
        } catch (IllegalArgumentException ex) {
            redirectAttributes.addFlashAttribute("errorMessage", ex.getMessage());
        }
        return "redirect:/refills";
    }
}

package com.meditrack.controller;

import com.meditrack.dto.MedicineFormDto;
import com.meditrack.model.FoodInstruction;
import com.meditrack.model.Medicine;
import com.meditrack.model.MedicineType;
import com.meditrack.model.User;
import com.meditrack.security.CustomUserDetails;
import com.meditrack.service.DoseLogService;
import com.meditrack.service.MedicineService;
import com.meditrack.service.UserService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/medicines")
public class MedicineController {

    private final MedicineService medicineService;
    private final UserService userService;
    private final DoseLogService doseLogService;

    public MedicineController(
        MedicineService medicineService,
        UserService userService,
        DoseLogService doseLogService
    ) {
        this.medicineService = medicineService;
        this.userService = userService;
        this.doseLogService = doseLogService;
    }

    @GetMapping
    public String listMedicines(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        model.addAttribute("activeNav", "medicines");
        model.addAttribute("medicines", medicineService.getUserMedicines(principal.getUserId()));
        return "medicines";
    }

    @GetMapping("/new")
    public String newMedicineForm(Model model) {
        model.addAttribute("activeNav", "medicines");
        model.addAttribute("medicineDto", new MedicineFormDto());
        populateEnums(model);
        return "medicine-form";
    }

    @GetMapping("/edit/{id}")
    public String editMedicineForm(
        @PathVariable Long id,
        @AuthenticationPrincipal CustomUserDetails principal,
        Model model
    ) {
        Medicine med = medicineService.getMedicineForUser(id, principal.getUserId());
        model.addAttribute("activeNav", "medicines");
        model.addAttribute("medicineDto", medicineService.toFormDto(med));
        populateEnums(model);
        return "medicine-form";
    }

    @PostMapping("/save")
    public String saveMedicine(
        @Valid @ModelAttribute("medicineDto") MedicineFormDto dto,
        BindingResult bindingResult,
        @AuthenticationPrincipal CustomUserDetails principal,
        Model model,
        RedirectAttributes redirectAttributes
    ) {
        if (bindingResult.hasErrors()) {
            model.addAttribute("activeNav", "medicines");
            populateEnums(model);
            return "medicine-form";
        }
        try {
            User user = userService.getCurrentUser(principal);
            medicineService.saveMedicine(user, dto);
            doseLogService.syncUserDosesForToday(user.getId());
            redirectAttributes.addFlashAttribute(
                "successMessage",
                dto.getId() != null ? "Medicine updated successfully." : "Medicine added successfully."
            );
            return "redirect:/medicines";
        } catch (IllegalArgumentException ex) {
            model.addAttribute("activeNav", "medicines");
            model.addAttribute("errorMessage", ex.getMessage());
            populateEnums(model);
            return "medicine-form";
        }
    }

    @PostMapping("/delete/{id}")
    public String deleteMedicine(
        @PathVariable Long id,
        @AuthenticationPrincipal CustomUserDetails principal,
        RedirectAttributes redirectAttributes
    ) {
        medicineService.deleteMedicine(id, principal.getUserId());
        redirectAttributes.addFlashAttribute("successMessage", "Medicine removed.");
        return "redirect:/medicines";
    }

    private void populateEnums(Model model) {
        model.addAttribute("medicineTypes", MedicineType.values());
        model.addAttribute("foodInstructions", FoodInstruction.values());
    }
}

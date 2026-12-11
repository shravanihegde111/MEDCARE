package com.meditrack.controller;

import com.meditrack.dto.HealthRecordDto;
import com.meditrack.dto.ProfileUpdateDto;
import com.meditrack.model.User;
import com.meditrack.security.CustomUserDetails;
import com.meditrack.service.HealthRecordService;
import com.meditrack.service.UserService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class HealthRecordController {

    private final HealthRecordService healthRecordService;
    private final UserService userService;

    public HealthRecordController(HealthRecordService healthRecordService, UserService userService) {
        this.healthRecordService = healthRecordService;
        this.userService = userService;
    }

    @GetMapping("/health-records")
    public String healthRecordsPage(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        User user = userService.getCurrentUser(principal);
        model.addAttribute("activeNav", "health");
        model.addAttribute("user", user);
        model.addAttribute("records", healthRecordService.getAllForUser(user.getId()));
        if (!model.containsAttribute("healthRecordDto")) {
            model.addAttribute("healthRecordDto", new HealthRecordDto());
        }
        return "health-records";
    }

    @PostMapping("/health-records/add")
    public String addHealthRecord(
        @Valid @ModelAttribute("healthRecordDto") HealthRecordDto dto,
        BindingResult bindingResult,
        @AuthenticationPrincipal CustomUserDetails principal,
        Model model,
        RedirectAttributes redirectAttributes
    ) {
        User user = userService.getCurrentUser(principal);
        if (bindingResult.hasErrors()) {
            model.addAttribute("activeNav", "health");
            model.addAttribute("user", user);
            model.addAttribute("records", healthRecordService.getAllForUser(user.getId()));
            return "health-records";
        }
        healthRecordService.addRecord(user, dto);
        redirectAttributes.addFlashAttribute("successMessage", "Health reading recorded.");
        return "redirect:/health-records";
    }

    @PostMapping("/health-records/delete/{id}")
    public String deleteHealthRecord(
        @PathVariable Long id,
        @AuthenticationPrincipal CustomUserDetails principal,
        RedirectAttributes redirectAttributes
    ) {
        healthRecordService.deleteRecord(id, principal.getUserId());
        redirectAttributes.addFlashAttribute("successMessage", "Health reading deleted.");
        return "redirect:/health-records";
    }

    @GetMapping("/profile")
    public String profilePage(@AuthenticationPrincipal CustomUserDetails principal, Model model) {
        User user = userService.getCurrentUser(principal);
        ProfileUpdateDto dto = new ProfileUpdateDto();
        dto.setName(user.getName());
        dto.setAge(user.getAge());
        dto.setGender(user.getGender());
        dto.setBloodGroup(user.getBloodGroup());
        dto.setAllergies(user.getAllergies());
        dto.setChronicConditions(user.getChronicConditions());

        model.addAttribute("activeNav", "profile");
        model.addAttribute("user", user);
        model.addAttribute("profileDto", dto);
        return "profile";
    }

    @PostMapping("/profile")
    public String updateProfile(
        @Valid @ModelAttribute("profileDto") ProfileUpdateDto dto,
        BindingResult bindingResult,
        @AuthenticationPrincipal CustomUserDetails principal,
        Model model,
        RedirectAttributes redirectAttributes
    ) {
        User user = userService.getCurrentUser(principal);
        if (bindingResult.hasErrors()) {
            model.addAttribute("activeNav", "profile");
            model.addAttribute("user", user);
            return "profile";
        }
        userService.updateProfile(user.getId(), dto);
        redirectAttributes.addFlashAttribute("successMessage", "Profile and medical summary updated.");
        return "redirect:/profile";
    }
}

package com.meditrack.dto;

import com.meditrack.model.FoodInstruction;
import com.meditrack.model.MedicineType;
import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;

public class MedicineFormDto {

    private Long id;

    @NotBlank(message = "Medicine name is required")
    @Size(max = 140, message = "Medicine name cannot exceed 140 characters")
    private String name;

    @NotBlank(message = "Dosage is required (e.g. 500 mg)")
    @Size(max = 60, message = "Dosage cannot exceed 60 characters")
    private String dosage;

    @NotNull(message = "Medicine type is required")
    private MedicineType type = MedicineType.TABLET;

    @NotNull(message = "Frequency is required")
    @Min(value = 1, message = "Frequency must be at least 1 time per day")
    @Max(value = 12, message = "Frequency cannot exceed 12 times per day")
    private Integer frequency = 1;

    @NotBlank(message = "Enter at least one timing in HH:mm format (e.g. 08:00, 20:00)")
    private String timingsInput = "08:00";

    @NotNull(message = "Start date is required")
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate startDate = LocalDate.now();

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate endDate;

    @NotNull(message = "Food instruction is required")
    private FoodInstruction foodInstruction = FoodInstruction.AFTER_FOOD;

    @Size(max = 500, message = "Notes cannot exceed 500 characters")
    private String notes;

    @NotNull(message = "Stock quantity is required")
    @Min(value = 0, message = "Stock quantity cannot be negative")
    private Integer stockQuantity = 30;

    @NotNull(message = "Refill threshold is required")
    @Min(value = 0, message = "Refill threshold cannot be negative")
    private Integer refillThreshold = 5;

    private boolean active = true;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDosage() {
        return dosage;
    }

    public void setDosage(String dosage) {
        this.dosage = dosage;
    }

    public MedicineType getType() {
        return type;
    }

    public void setType(MedicineType type) {
        this.type = type;
    }

    public Integer getFrequency() {
        return frequency;
    }

    public void setFrequency(Integer frequency) {
        this.frequency = frequency;
    }

    public String getTimingsInput() {
        return timingsInput;
    }

    public void setTimingsInput(String timingsInput) {
        this.timingsInput = timingsInput;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public FoodInstruction getFoodInstruction() {
        return foodInstruction;
    }

    public void setFoodInstruction(FoodInstruction foodInstruction) {
        this.foodInstruction = foodInstruction;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Integer getStockQuantity() {
        return stockQuantity;
    }

    public void setStockQuantity(Integer stockQuantity) {
        this.stockQuantity = stockQuantity;
    }

    public Integer getRefillThreshold() {
        return refillThreshold;
    }

    public void setRefillThreshold(Integer refillThreshold) {
        this.refillThreshold = refillThreshold;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }
}

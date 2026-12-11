package com.meditrack.dto;

import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;

public class HealthRecordDto {

    @NotNull(message = "Reading date is required")
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate recordedDate = LocalDate.now();

    @DecimalMin(value = "1.0", message = "Weight must be positive")
    @DecimalMax(value = "500.0", message = "Weight must be realistic")
    private Double weightKg;

    @Min(value = 40, message = "Systolic BP must be at least 40")
    @Max(value = 300, message = "Systolic BP must be at most 300")
    private Integer systolicBp;

    @Min(value = 20, message = "Diastolic BP must be at least 20")
    @Max(value = 200, message = "Diastolic BP must be at most 200")
    private Integer diastolicBp;

    @DecimalMin(value = "20.0", message = "Blood sugar must be at least 20 mg/dL")
    @DecimalMax(value = "1000.0", message = "Blood sugar must be at most 1000 mg/dL")
    private Double bloodSugarMgDl;

    @Size(max = 500, message = "Notes cannot exceed 500 characters")
    private String notes;

    public LocalDate getRecordedDate() {
        return recordedDate;
    }

    public void setRecordedDate(LocalDate recordedDate) {
        this.recordedDate = recordedDate;
    }

    public Double getWeightKg() {
        return weightKg;
    }

    public void setWeightKg(Double weightKg) {
        this.weightKg = weightKg;
    }

    public Integer getSystolicBp() {
        return systolicBp;
    }

    public void setSystolicBp(Integer systolicBp) {
        this.systolicBp = systolicBp;
    }

    public Integer getDiastolicBp() {
        return diastolicBp;
    }

    public void setDiastolicBp(Integer diastolicBp) {
        this.diastolicBp = diastolicBp;
    }

    public Double getBloodSugarMgDl() {
        return bloodSugarMgDl;
    }

    public void setBloodSugarMgDl(Double bloodSugarMgDl) {
        this.bloodSugarMgDl = bloodSugarMgDl;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}

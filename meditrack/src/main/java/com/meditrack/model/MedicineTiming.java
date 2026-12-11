package com.meditrack.model;

import jakarta.persistence.*;
import java.time.LocalTime;

@Entity
@Table(name = "medicine_timings")
public class MedicineTiming {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "medicine_id", nullable = false)
    private Medicine medicine;

    @Column(nullable = false)
    private LocalTime doseTime;

    public MedicineTiming() {
    }

    public MedicineTiming(LocalTime doseTime) {
        this.doseTime = doseTime;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Medicine getMedicine() {
        return medicine;
    }

    public void setMedicine(Medicine medicine) {
        this.medicine = medicine;
    }

    public LocalTime getDoseTime() {
        return doseTime;
    }

    public void setDoseTime(LocalTime doseTime) {
        this.doseTime = doseTime;
    }
}

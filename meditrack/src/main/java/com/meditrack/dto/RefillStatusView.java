package com.meditrack.dto;

import com.meditrack.model.Medicine;

public class RefillStatusView {

    private final Medicine medicine;
    private final int dailyDoses;
    private final int daysOfSupplyLeft;
    private final boolean refillSoon;

    public RefillStatusView(Medicine medicine, int dailyDoses, int daysOfSupplyLeft, boolean refillSoon) {
        this.medicine = medicine;
        this.dailyDoses = dailyDoses;
        this.daysOfSupplyLeft = daysOfSupplyLeft;
        this.refillSoon = refillSoon;
    }

    public Medicine getMedicine() {
        return medicine;
    }

    public int getDailyDoses() {
        return dailyDoses;
    }

    public int getDaysOfSupplyLeft() {
        return daysOfSupplyLeft;
    }

    public boolean isRefillSoon() {
        return refillSoon;
    }
}

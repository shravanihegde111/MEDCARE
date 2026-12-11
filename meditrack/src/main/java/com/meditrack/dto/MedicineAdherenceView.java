package com.meditrack.dto;

public class MedicineAdherenceView {

    private final String medicineName;
    private final String dosage;
    private final long totalScheduled;
    private final long takenCount;
    private final long skippedCount;
    private final long missedCount;
    private final double adherencePercent;

    public MedicineAdherenceView(
        String medicineName,
        String dosage,
        long totalScheduled,
        long takenCount,
        long skippedCount,
        long missedCount,
        double adherencePercent
    ) {
        this.medicineName = medicineName;
        this.dosage = dosage;
        this.totalScheduled = totalScheduled;
        this.takenCount = takenCount;
        this.skippedCount = skippedCount;
        this.missedCount = missedCount;
        this.adherencePercent = adherencePercent;
    }

    public String getMedicineName() {
        return medicineName;
    }

    public String getDosage() {
        return dosage;
    }

    public long getTotalScheduled() {
        return totalScheduled;
    }

    public long getTakenCount() {
        return takenCount;
    }

    public long getSkippedCount() {
        return skippedCount;
    }

    public long getMissedCount() {
        return missedCount;
    }

    public double getAdherencePercent() {
        return adherencePercent;
    }
}

package com.meditrack.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ReminderScheduler {

    private final DoseLogService doseLogService;

    public ReminderScheduler(DoseLogService doseLogService) {
        this.doseLogService = doseLogService;
    }

    // Runs every 60 seconds to generate today's doses, flag due reminders, and mark missed doses
    @Scheduled(fixedRate = 60000)
    public void processReminders() {
        doseLogService.runScheduledCycle();
    }
}

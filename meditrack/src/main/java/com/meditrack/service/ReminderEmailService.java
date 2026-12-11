package com.meditrack.service;

import com.meditrack.model.DoseLog;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class ReminderEmailService {

    private static final Logger log = LoggerFactory.getLogger(ReminderEmailService.class);

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${meditrack.mail.enabled:false}")
    private boolean mailEnabled;

    @Value("${meditrack.mail.from:noreply@meditrack.local}")
    private String fromAddress;

    public boolean sendDoseReminderEmail(DoseLog doseLog) {
        if (!mailEnabled || mailSender == null) {
            return false;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(fromAddress);
            msg.setTo(doseLog.getUser().getEmail());
            msg.setSubject("MediTrack Reminder: " + doseLog.getMedicine().getName());
            msg.setText(String.format(
                "Hello %s,%n%nIt is time to take your medicine:%n- Medicine: %s (%s)%n- Instruction: %s%n- Scheduled Time: %s%n%nPlease mark your dose in MediTrack.",
                doseLog.getUser().getName(),
                doseLog.getMedicine().getName(),
                doseLog.getMedicine().getDosage(),
                doseLog.getMedicine().getFoodInstruction().getDisplayName(),
                doseLog.getDoseTime()
            ));
            mailSender.send(msg);
            return true;
        } catch (Exception ex) {
            log.warn("Failed to send reminder email to {}: {}", doseLog.getUser().getEmail(), ex.getMessage());
            return false;
        }
    }
}

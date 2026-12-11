package com.meditrack.config;

import com.meditrack.model.*;
import com.meditrack.repository.HealthRecordRepository;
import com.meditrack.repository.MedicineRepository;
import com.meditrack.repository.UserRepository;
import com.meditrack.service.DoseLogService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@Component
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final MedicineRepository medicineRepository;
    private final HealthRecordRepository healthRecordRepository;
    private final PasswordEncoder passwordEncoder;
    private final DoseLogService doseLogService;

    public DataInitializer(
        UserRepository userRepository,
        MedicineRepository medicineRepository,
        HealthRecordRepository healthRecordRepository,
        PasswordEncoder passwordEncoder,
        DoseLogService doseLogService
    ) {
        this.userRepository = userRepository;
        this.medicineRepository = medicineRepository;
        this.healthRecordRepository = healthRecordRepository;
        this.passwordEncoder = passwordEncoder;
        this.doseLogService = doseLogService;
    }

    @Override
    public void run(String... args) {
        if (userRepository.count() == 0) {
            User demo = new User();
            demo.setName("Alex Morgan");
            demo.setEmail("demo@meditrack.local");
            demo.setPassword(passwordEncoder.encode("password123"));
            demo.setAge(34);
            demo.setGender("Female");
            demo.setBloodGroup("O+");
            demo.setAllergies("Penicillin");
            demo.setChronicConditions("Mild Seasonal Asthma");
            userRepository.save(demo);

            LocalDate today = LocalDate.now();
            LocalTime now = LocalTime.now().withSecond(0).withNano(0);
            LocalTime dueTime = now.isAfter(LocalTime.of(0, 15)) ? now.minusMinutes(10) : LocalTime.of(0, 0);
            LocalTime upcomingTime = now.isBefore(LocalTime.of(20, 55)) ? now.plusHours(3) : LocalTime.of(23, 55);

            Medicine med1 = new Medicine();
            med1.setUser(demo);
            med1.setName("Paracetamol");
            med1.setDosage("500 mg");
            med1.setType(MedicineType.TABLET);
            med1.setFrequency(2);
            med1.setStartDate(today.minusDays(2));
            med1.setFoodInstruction(FoodInstruction.AFTER_FOOD);
            med1.setNotes("Take with a full glass of water.");
            med1.setStockQuantity(4); // Intentionally <= refillThreshold to showcase Refill Soon alert
            med1.setRefillThreshold(6);
            med1.replaceTimings(List.of(
                new MedicineTiming(dueTime),
                new MedicineTiming(upcomingTime)
            ));
            medicineRepository.save(med1);

            Medicine med2 = new Medicine();
            med2.setUser(demo);
            med2.setName("Vitamin D3");
            med2.setDosage("1000 IU");
            med2.setType(MedicineType.CAPSULE);
            med2.setFrequency(1);
            med2.setStartDate(today.minusDays(5));
            med2.setFoodInstruction(FoodInstruction.WITH_FOOD);
            med2.setNotes("Daily morning supplement.");
            med2.setStockQuantity(25);
            med2.setRefillThreshold(5);
            med2.replaceTimings(List.of(new MedicineTiming(LocalTime.of(9, 0))));
            medicineRepository.save(med2);

            Medicine med3 = new Medicine();
            med3.setUser(demo);
            med3.setName("Amoxicillin Syrup");
            med3.setDosage("5 ml");
            med3.setType(MedicineType.SYRUP);
            med3.setFrequency(1);
            med3.setStartDate(today);
            med3.setEndDate(today.plusDays(7));
            med3.setFoodInstruction(FoodInstruction.BEFORE_FOOD);
            med3.setNotes("Complete full 7-day course.");
            med3.setStockQuantity(14);
            med3.setRefillThreshold(4);
            med3.replaceTimings(List.of(new MedicineTiming(LocalTime.of(21, 0))));
            medicineRepository.save(med3);

            HealthRecord hr1 = new HealthRecord();
            hr1.setUser(demo);
            hr1.setRecordedDate(today.minusDays(7));
            hr1.setWeightKg(66.2);
            hr1.setSystolicBp(118);
            hr1.setDiastolicBp(76);
            hr1.setBloodSugarMgDl(94.0);
            hr1.setNotes("Routine weekly morning check.");
            healthRecordRepository.save(hr1);

            HealthRecord hr2 = new HealthRecord();
            hr2.setUser(demo);
            hr2.setRecordedDate(today);
            hr2.setWeightKg(65.8);
            hr2.setSystolicBp(116);
            hr2.setDiastolicBp(74);
            hr2.setBloodSugarMgDl(91.5);
            hr2.setNotes("Fasting reading before breakfast.");
            healthRecordRepository.save(hr2);
        }

        // Ensure today's doses are generated immediately on application startup
        doseLogService.runScheduledCycle();
    }
}

package com.meditrack.service;

import com.meditrack.dto.MedicineFormDto;
import com.meditrack.dto.RefillStatusView;
import com.meditrack.exception.ResourceNotFoundException;
import com.meditrack.model.Medicine;
import com.meditrack.model.MedicineTiming;
import com.meditrack.model.User;
import com.meditrack.repository.MedicineRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class MedicineService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private final MedicineRepository medicineRepository;

    public MedicineService(MedicineRepository medicineRepository) {
        this.medicineRepository = medicineRepository;
    }

    @Transactional(readOnly = true)
    public List<Medicine> getUserMedicines(Long userId) {
        return medicineRepository.findByUserIdOrderByNameAsc(userId);
    }

    @Transactional(readOnly = true)
    public long countActiveMedicines(Long userId) {
        return medicineRepository.countByUserIdAndActiveTrue(userId);
    }

    @Transactional(readOnly = true)
    public Medicine getMedicineForUser(Long medicineId, Long userId) {
        return medicineRepository.findByIdAndUserId(medicineId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Medicine not found."));
    }

    @Transactional(readOnly = true)
    public MedicineFormDto toFormDto(Medicine med) {
        MedicineFormDto dto = new MedicineFormDto();
        dto.setId(med.getId());
        dto.setName(med.getName());
        dto.setDosage(med.getDosage());
        dto.setType(med.getType());
        dto.setFrequency(med.getFrequency());
        dto.setStartDate(med.getStartDate());
        dto.setEndDate(med.getEndDate());
        dto.setFoodInstruction(med.getFoodInstruction());
        dto.setNotes(med.getNotes());
        dto.setStockQuantity(med.getStockQuantity());
        dto.setRefillThreshold(med.getRefillThreshold());
        dto.setActive(med.isActive());

        String joinedTimings = med.getTimings().stream()
            .map(t -> t.getDoseTime().format(TIME_FMT))
            .collect(Collectors.joining(", "));
        dto.setTimingsInput(joinedTimings);
        return dto;
    }

    @Transactional
    public Medicine saveMedicine(User user, MedicineFormDto dto) {
        if (dto.getEndDate() != null && dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new IllegalArgumentException("End date cannot be earlier than start date.");
        }

        List<LocalTime> parsedTimings = parseTimings(dto.getTimingsInput());
        if (parsedTimings.isEmpty()) {
            throw new IllegalArgumentException("Please enter at least one valid time in HH:mm format (e.g. 08:00, 20:00).");
        }

        Medicine med;
        if (dto.getId() != null) {
            med = getMedicineForUser(dto.getId(), user.getId());
        } else {
            med = new Medicine();
            med.setUser(user);
        }

        med.setName(dto.getName().trim());
        med.setDosage(dto.getDosage().trim());
        med.setType(dto.getType());
        med.setFrequency(dto.getFrequency());
        med.setStartDate(dto.getStartDate());
        med.setEndDate(dto.getEndDate());
        med.setFoodInstruction(dto.getFoodInstruction());
        med.setNotes(dto.getNotes() != null ? dto.getNotes().trim() : null);
        med.setStockQuantity(dto.getStockQuantity());
        med.setRefillThreshold(dto.getRefillThreshold());
        med.setActive(dto.isActive());

        List<MedicineTiming> timingEntities = parsedTimings.stream()
            .map(MedicineTiming::new)
            .toList();
        med.replaceTimings(timingEntities);

        return medicineRepository.save(med);
    }

    @Transactional
    public void deleteMedicine(Long medicineId, Long userId) {
        Medicine med = getMedicineForUser(medicineId, userId);
        medicineRepository.delete(med);
    }

    @Transactional
    public void markAsRefilled(Long medicineId, Long userId, int addedStock) {
        if (addedStock <= 0) {
            throw new IllegalArgumentException("Refill quantity must be greater than zero.");
        }
        Medicine med = getMedicineForUser(medicineId, userId);
        med.setStockQuantity(med.getStockQuantity() + addedStock);
        medicineRepository.save(med);
    }

    @Transactional(readOnly = true)
    public List<RefillStatusView> getRefillStatusesSortedByUrgency(Long userId) {
        List<Medicine> medicines = medicineRepository.findByUserIdOrderByNameAsc(userId);
        return medicines.stream()
            .filter(Medicine::isActive)
            .map(med -> {
                int dailyDoses = Math.max(1, med.getTimings().isEmpty() ? med.getFrequency() : med.getTimings().size());
                int daysLeft = med.getStockQuantity() / dailyDoses;
                boolean refillSoon = med.getStockQuantity() <= med.getRefillThreshold();
                return new RefillStatusView(med, dailyDoses, daysLeft, refillSoon);
            })
            .sorted(
                Comparator.comparing(RefillStatusView::isRefillSoon).reversed()
                    .thenComparingInt(RefillStatusView::getDaysOfSupplyLeft)
                    .thenComparingInt(v -> v.getMedicine().getStockQuantity())
            )
            .toList();
    }

    private List<LocalTime> parseTimings(String timingsInput) {
        if (timingsInput == null || timingsInput.isBlank()) {
            return List.of();
        }
        Set<LocalTime> uniqueTimes = new TreeSet<>();
        String[] parts = timingsInput.split("[,\\s]+");
        for (String raw : parts) {
            String token = raw.trim();
            if (token.isEmpty()) continue;
            try {
                // Support both H:mm and HH:mm
                if (token.length() == 4 && token.charAt(1) == ':') {
                    token = "0" + token;
                }
                uniqueTimes.add(LocalTime.parse(token, TIME_FMT));
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException("Invalid time '" + raw + "'. Use 24-hour HH:mm format (e.g. 08:00, 14:30).");
            }
        }
        return new ArrayList<>(uniqueTimes);
    }
}

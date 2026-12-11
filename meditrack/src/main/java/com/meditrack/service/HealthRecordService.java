package com.meditrack.service;

import com.meditrack.dto.HealthRecordDto;
import com.meditrack.exception.ResourceNotFoundException;
import com.meditrack.model.HealthRecord;
import com.meditrack.model.User;
import com.meditrack.repository.HealthRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class HealthRecordService {

    private final HealthRecordRepository healthRecordRepository;

    public HealthRecordService(HealthRecordRepository healthRecordRepository) {
        this.healthRecordRepository = healthRecordRepository;
    }

    @Transactional(readOnly = true)
    public List<HealthRecord> getAllForUser(Long userId) {
        return healthRecordRepository.findByUserIdOrderByRecordedDateDescIdDesc(userId);
    }

    @Transactional(readOnly = true)
    public List<HealthRecord> getLatestForUser(Long userId) {
        return healthRecordRepository.findTop5ByUserIdOrderByRecordedDateDescIdDesc(userId);
    }

    @Transactional
    public HealthRecord addRecord(User user, HealthRecordDto dto) {
        HealthRecord record = new HealthRecord();
        record.setUser(user);
        record.setRecordedDate(dto.getRecordedDate());
        record.setWeightKg(dto.getWeightKg());
        record.setSystolicBp(dto.getSystolicBp());
        record.setDiastolicBp(dto.getDiastolicBp());
        record.setBloodSugarMgDl(dto.getBloodSugarMgDl());
        record.setNotes(dto.getNotes() != null && !dto.getNotes().isBlank() ? dto.getNotes().trim() : null);
        return healthRecordRepository.save(record);
    }

    @Transactional
    public void deleteRecord(Long recordId, Long userId) {
        HealthRecord record = healthRecordRepository.findByIdAndUserId(recordId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Health record not found."));
        healthRecordRepository.delete(record);
    }
}

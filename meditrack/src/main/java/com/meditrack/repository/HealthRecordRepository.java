package com.meditrack.repository;

import com.meditrack.model.HealthRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface HealthRecordRepository extends JpaRepository<HealthRecord, Long> {
    List<HealthRecord> findByUserIdOrderByRecordedDateDescIdDesc(Long userId);
    List<HealthRecord> findTop5ByUserIdOrderByRecordedDateDescIdDesc(Long userId);
    Optional<HealthRecord> findByIdAndUserId(Long id, Long userId);
}

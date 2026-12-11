package com.meditrack.repository;

import com.meditrack.model.DoseLog;
import com.meditrack.model.DoseStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

public interface DoseLogRepository extends JpaRepository<DoseLog, Long> {

    boolean existsByMedicineIdAndDoseDateAndDoseTime(Long medicineId, LocalDate doseDate, LocalTime doseTime);

    @EntityGraph(attributePaths = "medicine")
    List<DoseLog> findByUserIdAndDoseDateOrderByDoseTimeAsc(Long userId, LocalDate doseDate);

    @EntityGraph(attributePaths = "medicine")
    Optional<DoseLog> findByIdAndUserId(Long id, Long userId);

    @EntityGraph(attributePaths = {"medicine", "user"})
    List<DoseLog> findByStatusAndDoseDateLessThanEqual(DoseStatus status, LocalDate date);

    @EntityGraph(attributePaths = "medicine")
    @Query("""
        SELECT d FROM DoseLog d
        WHERE d.user.id = :userId
          AND (:fromDate IS NULL OR d.doseDate >= :fromDate)
          AND (:toDate IS NULL OR d.doseDate <= :toDate)
          AND (:medicineId IS NULL OR d.medicine.id = :medicineId)
        ORDER BY d.doseDate DESC, d.doseTime DESC
        """)
    List<DoseLog> findFilteredHistory(
        @Param("userId") Long userId,
        @Param("fromDate") LocalDate fromDate,
        @Param("toDate") LocalDate toDate,
        @Param("medicineId") Long medicineId
    );

    @EntityGraph(attributePaths = "medicine")
    List<DoseLog> findByUserId(Long userId);
}

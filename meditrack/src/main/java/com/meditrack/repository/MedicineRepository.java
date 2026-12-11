package com.meditrack.repository;

import com.meditrack.model.Medicine;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface MedicineRepository extends JpaRepository<Medicine, Long> {

    @EntityGraph(attributePaths = "timings")
    List<Medicine> findByUserIdOrderByNameAsc(Long userId);

    @EntityGraph(attributePaths = "timings")
    Optional<Medicine> findByIdAndUserId(Long id, Long userId);

    long countByUserIdAndActiveTrue(Long userId);

    @EntityGraph(attributePaths = {"timings", "user"})
    List<Medicine> findByActiveTrueAndStartDateLessThanEqual(LocalDate date);

    @EntityGraph(attributePaths = "timings")
    List<Medicine> findByUserIdAndActiveTrueAndStartDateLessThanEqual(Long userId, LocalDate date);
}

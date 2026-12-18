package com.billapp.repository;

import com.billapp.entity.AttendanceEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface AttendanceRepository extends JpaRepository<AttendanceEntry, Long> {

    List<AttendanceEntry> findByUserIdAndWorkDateBetweenOrderByWorkDate(Long userId, LocalDate from, LocalDate to);

    Optional<AttendanceEntry> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    @Modifying
    @Query("DELETE FROM AttendanceEntry a WHERE a.user.id = :userId")
    int deleteByUserId(@Param("userId") Long userId);
}

package com.billapp.controller;

import com.billapp.dto.Dtos.AttendanceDay;
import com.billapp.dto.Dtos.AttendanceSummary;
import com.billapp.dto.Dtos.SaveAttendanceRequest;
import com.billapp.service.AttendanceService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;

/** Daily hours per user (admin only). Dates are yyyy-MM-dd, months yyyy-MM. */
@RestController
@RequestMapping("/api/attendance")
@PreAuthorize("hasRole('ADMIN')")
public class AttendanceController {

    @Autowired private AttendanceService attendanceService;

    @GetMapping("/{userId}")
    public ResponseEntity<List<AttendanceDay>> getDays(
            @PathVariable Long userId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(attendanceService.getDays(userId, from, to));
    }

    @PutMapping("/{userId}/{date}")
    public ResponseEntity<AttendanceDay> save(
            @PathVariable Long userId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestBody SaveAttendanceRequest request) {
        return ResponseEntity.ok(attendanceService.save(userId, date, request));
    }

    @DeleteMapping("/{userId}/{date}")
    public ResponseEntity<Void> clear(
            @PathVariable Long userId,
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        attendanceService.clear(userId, date);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{userId}/summary")
    public ResponseEntity<AttendanceSummary> summary(
            @PathVariable Long userId,
            @RequestParam String from,
            @RequestParam String to) {
        return ResponseEntity.ok(attendanceService.summary(userId, month(from), month(to)));
    }

    /** Parses "yyyy-MM"; a bad value is a 400 with a clear message. */
    private static YearMonth month(String value) {
        try {
            return YearMonth.parse(value);
        } catch (DateTimeParseException e) {
            throw new RuntimeException("Months must look like 2026-12");
        }
    }
}

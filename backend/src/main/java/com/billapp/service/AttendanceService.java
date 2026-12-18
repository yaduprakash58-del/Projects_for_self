package com.billapp.service;

import com.billapp.dto.Dtos.AttendanceDay;
import com.billapp.dto.Dtos.AttendanceMonth;
import com.billapp.dto.Dtos.AttendanceSummary;
import com.billapp.dto.Dtos.SaveAttendanceRequest;
import com.billapp.entity.AttendanceEntry;
import com.billapp.entity.User;
import com.billapp.repository.AttendanceRepository;
import com.billapp.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Daily attendance hours per user, with month-by-month totals. */
@Service
public class AttendanceService {

    static final BigDecimal MIN_HOURS = new BigDecimal("0.25");
    static final BigDecimal MAX_HOURS = new BigDecimal("24");
    /** Longest range for one request, so a single call stays small (about 2 years of days). */
    static final int MAX_MONTHS = 24;

    @Autowired private AttendanceRepository attendanceRepository;
    @Autowired private UserRepository userRepository;

    /** Entries for one user between two dates (inclusive), oldest first. */
    @Transactional(readOnly = true)
    public List<AttendanceDay> getDays(Long userId, LocalDate from, LocalDate to) {
        checkRange(YearMonth.from(from), YearMonth.from(to));
        requireUser(userId);
        return attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDate(userId, from, to).stream()
            .map(e -> new AttendanceDay(e.getWorkDate(), e.getHours(), e.getNote()))
            .toList();
    }

    /** Creates or replaces the hours for one user on one day. */
    @Transactional
    public AttendanceDay save(Long userId, LocalDate date, SaveAttendanceRequest request) {
        User user = requireUser(userId);
        BigDecimal hours = validHours(request.getHours());
        String note = request.getNote() == null || request.getNote().isBlank() ? null : request.getNote().trim();
        if (note != null && note.length() > 255) throw new RuntimeException("Note must be at most 255 characters");

        AttendanceEntry entry = attendanceRepository.findByUserIdAndWorkDate(userId, date)
            .orElseGet(() -> AttendanceEntry.builder().user(user).workDate(date).build());
        entry.setHours(hours);
        entry.setNote(note);
        entry.setUpdatedBy(currentUsername());
        AttendanceEntry saved = attendanceRepository.save(entry);
        return new AttendanceDay(saved.getWorkDate(), saved.getHours(), saved.getNote());
    }

    /** Removes the entry for one user on one day (no error if there was none). */
    @Transactional
    public void clear(Long userId, LocalDate date) {
        requireUser(userId);
        attendanceRepository.findByUserIdAndWorkDate(userId, date).ifPresent(attendanceRepository::delete);
    }

    /**
     * Totals per month from {@code fromMonth} to {@code toMonth} (inclusive). Every month in the
     * range is listed, including months with no entries, so the table has no gaps.
     */
    @Transactional(readOnly = true)
    public AttendanceSummary summary(Long userId, YearMonth fromMonth, YearMonth toMonth) {
        checkRange(fromMonth, toMonth);
        User user = requireUser(userId);
        List<AttendanceEntry> entries = attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDate(
            userId, fromMonth.atDay(1), toMonth.atEndOfMonth());
        return summarize(user, fromMonth, toMonth, entries);
    }

    static AttendanceSummary summarize(User user, YearMonth fromMonth, YearMonth toMonth, List<AttendanceEntry> entries) {
        Map<YearMonth, BigDecimal> hours = new LinkedHashMap<>();
        Map<YearMonth, Integer> days = new LinkedHashMap<>();
        for (YearMonth m = fromMonth; !m.isAfter(toMonth); m = m.plusMonths(1)) {
            hours.put(m, BigDecimal.ZERO);
            days.put(m, 0);
        }
        for (AttendanceEntry e : entries) {
            YearMonth m = YearMonth.from(e.getWorkDate());
            if (!hours.containsKey(m)) continue;
            hours.merge(m, e.getHours(), BigDecimal::add);
            days.merge(m, 1, Integer::sum);
        }

        List<AttendanceMonth> months = new ArrayList<>();
        BigDecimal totalHours = BigDecimal.ZERO;
        int totalDays = 0;
        for (YearMonth m : hours.keySet()) {
            BigDecimal h = hours.get(m).setScale(2, RoundingMode.HALF_UP);
            int d = days.get(m);
            months.add(new AttendanceMonth(m.toString(), h, d, average(h, d)));
            totalHours = totalHours.add(h);
            totalDays += d;
        }
        return new AttendanceSummary(user.getId(), user.getUsername(), fromMonth.toString(), toMonth.toString(),
            months, totalHours.setScale(2, RoundingMode.HALF_UP), totalDays, average(totalHours, totalDays));
    }

    private static BigDecimal average(BigDecimal hours, int days) {
        return days == 0 ? BigDecimal.ZERO.setScale(2)
            : hours.divide(BigDecimal.valueOf(days), 2, RoundingMode.HALF_UP);
    }

    static BigDecimal validHours(BigDecimal hours) {
        if (hours == null) throw new RuntimeException("Hours are required");
        if (hours.compareTo(MIN_HOURS) < 0 || hours.compareTo(MAX_HOURS) > 0) {
            throw new RuntimeException("Hours must be between 0.25 and 24");
        }
        if (hours.stripTrailingZeros().scale() > 2) {
            throw new RuntimeException("Hours can have at most 2 decimal places");
        }
        return hours.setScale(2, RoundingMode.UNNECESSARY);
    }

    static void checkRange(YearMonth from, YearMonth to) {
        if (from == null || to == null) throw new RuntimeException("From and to are required");
        if (to.isBefore(from)) throw new RuntimeException("'To' must not be before 'from'");
        if (ChronoUnit.MONTHS.between(from, to) + 1 > MAX_MONTHS) {
            throw new RuntimeException("Choose at most " + MAX_MONTHS + " months at a time");
        }
    }

    private User requireUser(Long userId) {
        return userRepository.findById(userId).orElseThrow(() -> new RuntimeException("User not found"));
    }

    private static String currentUsername() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? null : auth.getName();
    }
}

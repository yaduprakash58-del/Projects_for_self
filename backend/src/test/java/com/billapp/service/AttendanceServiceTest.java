package com.billapp.service;

import com.billapp.dto.Dtos.AttendanceDay;
import com.billapp.dto.Dtos.AttendanceSummary;
import com.billapp.dto.Dtos.SaveAttendanceRequest;
import com.billapp.entity.AttendanceEntry;
import com.billapp.entity.User;
import com.billapp.repository.AttendanceRepository;
import com.billapp.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AttendanceServiceTest {

    @Mock private AttendanceRepository attendanceRepository;
    @Mock private UserRepository userRepository;
    @InjectMocks private AttendanceService service;

    private final User amit = User.builder().id(2L).username("amit").build();

    private static AttendanceEntry entry(String date, String hours) {
        return AttendanceEntry.builder().workDate(LocalDate.parse(date)).hours(new BigDecimal(hours)).build();
    }

    // ---------- hours validation ----------

    @Test
    void acceptsQuarterHourToTwentyFour() {
        assertEquals(new BigDecimal("0.25"), AttendanceService.validHours(new BigDecimal("0.25")));
        assertEquals(new BigDecimal("24.00"), AttendanceService.validHours(new BigDecimal("24")));
        assertEquals(new BigDecimal("7.50"), AttendanceService.validHours(new BigDecimal("7.5")));
    }

    @Test
    void rejectsOutOfRangeMissingOrTooPreciseHours() {
        assertThrows(RuntimeException.class, () -> AttendanceService.validHours(null));
        assertThrows(RuntimeException.class, () -> AttendanceService.validHours(new BigDecimal("0")));
        assertThrows(RuntimeException.class, () -> AttendanceService.validHours(new BigDecimal("-1")));
        assertThrows(RuntimeException.class, () -> AttendanceService.validHours(new BigDecimal("24.01")));
        assertThrows(RuntimeException.class, () -> AttendanceService.validHours(new BigDecimal("1.333")));
    }

    // ---------- save / clear ----------

    @Test
    void savingANewDayCreatesAnEntryForThatUser() {
        when(userRepository.findById(2L)).thenReturn(Optional.of(amit));
        when(attendanceRepository.findByUserIdAndWorkDate(2L, LocalDate.parse("2026-12-18"))).thenReturn(Optional.empty());
        when(attendanceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        AttendanceDay day = service.save(2L, LocalDate.parse("2026-12-18"),
            new SaveAttendanceRequest(new BigDecimal("8"), "  site visit  "));

        ArgumentCaptor<AttendanceEntry> saved = ArgumentCaptor.forClass(AttendanceEntry.class);
        verify(attendanceRepository).save(saved.capture());
        assertSame(amit, saved.getValue().getUser());
        assertEquals(new BigDecimal("8.00"), day.hours());
        assertEquals("site visit", day.note());
    }

    @Test
    void savingAnExistingDayReplacesItsHours() {
        AttendanceEntry existing = entry("2026-12-18", "4");
        existing.setUser(amit);
        when(userRepository.findById(2L)).thenReturn(Optional.of(amit));
        when(attendanceRepository.findByUserIdAndWorkDate(2L, LocalDate.parse("2026-12-18"))).thenReturn(Optional.of(existing));
        when(attendanceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.save(2L, LocalDate.parse("2026-12-18"), new SaveAttendanceRequest(new BigDecimal("9.5"), ""));

        assertEquals(new BigDecimal("9.50"), existing.getHours());
        assertNull(existing.getNote(), "blank note is stored as no note");
        verify(attendanceRepository).save(existing);
    }

    @Test
    void unknownUserIsRejected() {
        when(userRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(RuntimeException.class,
            () -> service.save(99L, LocalDate.now(), new SaveAttendanceRequest(BigDecimal.ONE, null)));
        verify(attendanceRepository, never()).save(any());
    }

    @Test
    void clearingADayWithoutEntryIsFine() {
        when(userRepository.findById(2L)).thenReturn(Optional.of(amit));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(2L), any())).thenReturn(Optional.empty());
        assertDoesNotThrow(() -> service.clear(2L, LocalDate.parse("2026-12-18")));
        verify(attendanceRepository, never()).delete(any());
    }

    // ---------- monthly summary ----------

    @Test
    void summaryListsEveryMonthIncludingEmptyOnesWithTotalsAndAverages() {
        List<AttendanceEntry> entries = List.of(
            entry("2026-10-01", "8"), entry("2026-10-02", "7.5"),
            entry("2026-12-05", "4"), entry("2026-12-06", "9"), entry("2026-12-07", "6.25"));

        AttendanceSummary s = AttendanceService.summarize(amit, YearMonth.of(2026, 10), YearMonth.of(2026, 12), entries);

        assertEquals(3, s.months().size());
        assertEquals("2026-10", s.months().get(0).month());
        assertEquals(new BigDecimal("15.50"), s.months().get(0).totalHours());
        assertEquals(2, s.months().get(0).daysWorked());
        assertEquals(new BigDecimal("7.75"), s.months().get(0).averageHours());

        assertEquals("2026-11", s.months().get(1).month());
        assertEquals(new BigDecimal("0.00"), s.months().get(1).totalHours());
        assertEquals(0, s.months().get(1).daysWorked());

        assertEquals(new BigDecimal("19.25"), s.months().get(2).totalHours());
        assertEquals(new BigDecimal("34.75"), s.totalHours());
        assertEquals(5, s.totalDays());
        assertEquals(new BigDecimal("6.95"), s.averageHours());
    }

    @Test
    void summaryAcrossYearEnd() {
        AttendanceSummary s = AttendanceService.summarize(amit, YearMonth.of(2026, 12), YearMonth.of(2027, 1),
            List.of(entry("2026-12-31", "8"), entry("2027-01-01", "2")));
        assertEquals(List.of("2026-12", "2027-01"), s.months().stream().map(m -> m.month()).toList());
        assertEquals(new BigDecimal("10.00"), s.totalHours());
    }

    @Test
    void summaryRangeRules() {
        assertThrows(RuntimeException.class, () -> AttendanceService.checkRange(YearMonth.of(2026, 5), YearMonth.of(2026, 4)));
        assertDoesNotThrow(() -> AttendanceService.checkRange(YearMonth.of(2025, 1), YearMonth.of(2026, 12)));  // 24 months
        assertThrows(RuntimeException.class, () -> AttendanceService.checkRange(YearMonth.of(2025, 1), YearMonth.of(2027, 1)));
    }
}

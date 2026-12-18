package com.billapp.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LoginAttemptServiceTest {

    private final LoginAttemptService service = new LoginAttemptService();

    @Test
    void notBlockedBeforeTheLimit() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES - 1; i++) {
            service.recordFailure("admin");
        }
        assertEquals(0, service.minutesUntilUnblocked("admin"));
    }

    @Test
    void blockedAfterTheLimit() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES; i++) {
            service.recordFailure("admin");
        }
        long minutes = service.minutesUntilUnblocked("admin");
        assertTrue(minutes >= 1 && minutes <= LoginAttemptService.WINDOW.toMinutes(), "minutes=" + minutes);
    }

    @Test
    void usernameMatchIgnoresCaseAndSpaces() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES; i++) {
            service.recordFailure(i % 2 == 0 ? "Admin" : " admin ");
        }
        assertTrue(service.minutesUntilUnblocked("ADMIN") > 0);
    }

    @Test
    void successfulLoginClearsFailures() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES - 1; i++) {
            service.recordFailure("amit");
        }
        service.recordSuccess("amit");
        service.recordFailure("amit");
        assertEquals(0, service.minutesUntilUnblocked("amit"));
    }

    @Test
    void otherUsernamesAreNotAffected() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES; i++) {
            service.recordFailure("admin");
        }
        assertEquals(0, service.minutesUntilUnblocked("Sunil"));
    }

    @Test
    void floodingWithOtherUsernamesDoesNotLiftAnActiveLockout() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES; i++) {
            service.recordFailure("admin");
        }
        for (int i = 0; i < LoginAttemptService.MAX_TRACKED_USERNAMES + 50; i++) {
            service.recordFailure("random-user-" + i);
        }
        assertTrue(service.minutesUntilUnblocked("admin") > 0, "admin lockout must survive a flood");
    }

    @Test
    void nullUsernameDoesNotThrow() {
        service.recordFailure(null);
        assertEquals(0, service.minutesUntilUnblocked(null));
    }
}

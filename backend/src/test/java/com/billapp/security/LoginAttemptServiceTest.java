package com.billapp.security;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LoginAttemptServiceTest {

    private static final String HOME = "203.0.113.10";
    private static final String ATTACKER = "198.51.100.7";

    private final LoginAttemptService service = new LoginAttemptService();

    /** Uses up n attempts (each acquired attempt counts as a failure unless a success follows). */
    private void fail(String user, String ip, int n) {
        for (int i = 0; i < n; i++) service.tryAcquire(user, ip);
    }

    @Test
    void allowsAttemptsUpToTheLimitThenBlocks() {
        fail("admin", ATTACKER, LoginAttemptService.MAX_FAILURES_PER_USER_IP);
        long minutes = service.tryAcquire("admin", ATTACKER);
        assertTrue(minutes >= 1 && minutes <= LoginAttemptService.WINDOW.toMinutes(), "minutes=" + minutes);
    }

    @Test
    void attackerElsewhereCannotLockTheUserOutOfTheirOwnNetwork() {
        fail("admin", ATTACKER, LoginAttemptService.MAX_FAILURES_PER_USER_IP + 3);
        assertEquals(0, service.tryAcquire("admin", HOME));
    }

    @Test
    void unknownAndRealUsernamesAreTreatedTheSame() {
        fail("admin", ATTACKER, LoginAttemptService.MAX_FAILURES_PER_USER_IP);
        fail("no-such-user", ATTACKER, LoginAttemptService.MAX_FAILURES_PER_USER_IP);
        assertTrue(service.tryAcquire("admin", ATTACKER) > 0);
        assertTrue(service.tryAcquire("no-such-user", ATTACKER) > 0, "a 429 must not reveal whether the account exists");
    }

    @Test
    void sprayingManyUsernamesFromOneIpIsBlocked() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES_PER_IP; i++) {
            service.tryAcquire("user" + i, ATTACKER);
        }
        assertTrue(service.tryAcquire("admin", ATTACKER) > 0);
        assertEquals(0, service.tryAcquire("admin", HOME), "other IPs are unaffected");
    }

    @Test
    void usernameMatchIgnoresCaseAndSpaces() {
        for (int i = 0; i < LoginAttemptService.MAX_FAILURES_PER_USER_IP; i++) {
            service.tryAcquire(i % 2 == 0 ? "Admin" : " admin ", ATTACKER);
        }
        assertTrue(service.tryAcquire("ADMIN", ATTACKER) > 0);
    }

    @Test
    void successfulLoginClearsTheUserCounterAndReleasesTheIpAttempt() {
        fail("amit", HOME, LoginAttemptService.MAX_FAILURES_PER_USER_IP - 1);
        assertEquals(0, service.tryAcquire("amit", HOME));
        service.recordSuccess("amit", HOME);
        fail("amit", HOME, LoginAttemptService.MAX_FAILURES_PER_USER_IP - 1);
        assertEquals(0, service.tryAcquire("amit", HOME));
    }

    @Test
    void parallelGuessesCannotExceedTheLimit() throws Exception {
        int threads = 50;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger allowed = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                if (service.tryAcquire("admin", ATTACKER) == 0) allowed.incrementAndGet();
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) f.get(10, TimeUnit.SECONDS);
        pool.shutdown();
        assertEquals(LoginAttemptService.MAX_FAILURES_PER_USER_IP, allowed.get());
    }

    @Test
    void floodingFromManyIpsFailsClosedInsteadOfDroppingLockouts() {
        fail("admin", ATTACKER, LoginAttemptService.MAX_FAILURES_PER_USER_IP);
        for (int i = 0; i < LoginAttemptService.MAX_TRACKED + 10; i++) {
            service.tryAcquire("x", "10.1." + (i / 250) + "." + (i % 250));
        }
        assertTrue(service.tryAcquire("admin", ATTACKER) > 0, "existing lockout survives the flood");
    }

    @Test
    void nullValuesDoNotThrow() {
        assertEquals(0, service.tryAcquire(null, null));
        service.recordSuccess(null, null);
    }
}

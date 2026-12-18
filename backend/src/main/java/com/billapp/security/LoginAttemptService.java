package com.billapp.security;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limits password guessing: after {@link #MAX_FAILURES} failed logins for a username within
 * {@link #WINDOW}, further attempts for that username are refused until the window has passed.
 * Kept per username (not per IP), because client IPs behind Render's proxy can be spoofed.
 * Callers should record failures only for usernames that exist, so the map stays as small as
 * the user table and cannot be flooded with made-up names.
 * In memory only: a restart clears it, which is acceptable for a single instance.
 */
@Service
public class LoginAttemptService {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final int MAX_TRACKED_USERNAMES = 10_000;

    private record Attempts(int failures, Instant firstFailure) {}

    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();

    /** @return minutes until the username may try again, or 0 if it is not blocked. */
    public long minutesUntilUnblocked(String username) {
        Attempts a = attempts.get(key(username));
        if (a == null || a.failures() < MAX_FAILURES) return 0;
        Duration left = Duration.between(Instant.now(), a.firstFailure().plus(WINDOW));
        if (left.isNegative() || left.isZero()) {
            attempts.remove(key(username));
            return 0;
        }
        return Math.max(1, (left.toSeconds() + 59) / 60);
    }

    public void recordFailure(String username) {
        String key = key(username);
        if (!attempts.containsKey(key) && attempts.size() >= MAX_TRACKED_USERNAMES) {
            evictExpired();
            // Still full: do not drop existing entries (that would lift active lockouts).
            if (attempts.size() >= MAX_TRACKED_USERNAMES) return;
        }
        Instant now = Instant.now();
        attempts.compute(key, (k, a) ->
            (a == null || now.isAfter(a.firstFailure().plus(WINDOW)))
                ? new Attempts(1, now)
                : new Attempts(a.failures() + 1, a.firstFailure()));
    }

    public void recordSuccess(String username) {
        attempts.remove(key(username));
    }

    private void evictExpired() {
        Instant cutoff = Instant.now().minus(WINDOW);
        attempts.entrySet().removeIf(e -> e.getValue().firstFailure().isBefore(cutoff));
    }

    private static String key(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }
}

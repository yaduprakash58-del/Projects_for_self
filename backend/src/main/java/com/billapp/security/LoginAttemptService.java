package com.billapp.security;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;

/**
 * Limits password guessing on /api/auth/login with two counters, both over a {@link #WINDOW}:
 * <ul>
 *   <li>per username + client IP: {@link #MAX_FAILURES_PER_USER_IP} failures block that pair.
 *       Keying by IP as well means someone elsewhere cannot lock a user out of their own network.</li>
 *   <li>per client IP: {@link #MAX_FAILURES_PER_IP} failures across all usernames block that IP,
 *       which stops password spraying and flooding the tracker from one address.</li>
 * </ul>
 * Accepted trade-off: the per-IP block also stops correct passwords from that IP (letting them
 * through would let a spraying attacker in as soon as one guess is right). The limit is set high
 * so that people sharing an office or NAT address are not blocked by ordinary typos; reaching it
 * takes {@value #MAX_FAILURES_PER_IP} failures in 15 minutes. A restart clears all blocks.
 * Every username is treated the same whether or not it exists, so a 429 does not reveal which
 * accounts exist. An attempt is reserved before the password is checked ({@link #tryAcquire}),
 * so parallel requests cannot all slip past the limit; a successful login releases it.
 * <p>
 * The client IP comes from {@code request.getRemoteAddr()}, which is the real client behind
 * Render's proxy because {@code server.forward-headers-strategy=native} is set. If the proxy's
 * address were seen instead, the per-IP counter would become one shared counter.
 * In memory only: a restart clears it, which is acceptable for a single instance.
 */
@Service
public class LoginAttemptService {

    static final int MAX_FAILURES_PER_USER_IP = 5;
    static final int MAX_FAILURES_PER_IP = 100;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final int MAX_TRACKED = 10_000;

    private static final class Counter {
        int count;
        final Instant start;
        Counter(Instant start) { this.start = start; }
        boolean expired(Instant now) { return !now.isBefore(start.plus(WINDOW)); }
    }

    private final Map<String, Counter> perUserIp = new HashMap<>();
    private final Map<String, Counter> perIp = new HashMap<>();

    /**
     * Reserves one login attempt for this username and IP.
     * @return 0 if the attempt may proceed (it is now counted), otherwise the minutes to wait.
     */
    public synchronized long tryAcquire(String username, String clientIp) {
        Instant now = Instant.now();
        String userKey = key(username) + "|" + ip(clientIp);
        String ipKey = ip(clientIp);

        Counter user = current(perUserIp, userKey, now);
        Counter addr = current(perIp, ipKey, now);
        if (user != null && user.count >= MAX_FAILURES_PER_USER_IP) return minutesLeft(user, now);
        if (addr != null && addr.count >= MAX_FAILURES_PER_IP) return minutesLeft(addr, now);

        if ((user == null && !hasRoom(perUserIp, now)) || (addr == null && !hasRoom(perIp, now))) {
            // Tracker full of live entries (a large distributed attack): fail closed rather than
            // stop counting, otherwise guesses would go unlimited.
            return WINDOW.toMinutes();
        }
        if (user == null) perUserIp.put(userKey, user = new Counter(now));
        if (addr == null) perIp.put(ipKey, addr = new Counter(now));
        user.count++;
        addr.count++;
        return 0;
    }

    /** A successful login clears this username + IP and gives back the reserved IP attempt. */
    public synchronized void recordSuccess(String username, String clientIp) {
        perUserIp.remove(key(username) + "|" + ip(clientIp));
        Counter addr = perIp.get(ip(clientIp));
        if (addr != null && addr.count > 0) addr.count--;
    }

    private static Counter current(Map<String, Counter> map, String key, Instant now) {
        Counter c = map.get(key);
        if (c != null && c.expired(now)) {
            map.remove(key);
            return null;
        }
        return c;
    }

    private static boolean hasRoom(Map<String, Counter> map, Instant now) {
        if (map.size() < MAX_TRACKED) return true;
        for (Iterator<Counter> it = map.values().iterator(); it.hasNext(); ) {
            if (it.next().expired(now)) it.remove();
        }
        return map.size() < MAX_TRACKED;
    }

    private static long minutesLeft(Counter c, Instant now) {
        long seconds = Duration.between(now, c.start.plus(WINDOW)).toSeconds();
        return Math.max(1, (seconds + 59) / 60);
    }

    private static String key(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }

    private static String ip(String clientIp) {
        return clientIp == null || clientIp.isBlank() ? "unknown" : clientIp.trim();
    }
}

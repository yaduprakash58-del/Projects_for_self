package com.billapp.security;

/** Password rules, checked after the password has been decrypted. */
public final class PasswordRules {
    public static final int MIN_LENGTH = 8;
    /**
     * BCrypt only uses the first 72 bytes of a password, so longer new passwords would only look
     * stronger. Applies to new passwords (create user, change password); login has no maximum,
     * so existing passwords of any length keep working.
     */
    public static final int MAX_BYTES = 72;

    private PasswordRules() {}

    /** @throws RuntimeException (400 with this message) if the password breaks a rule. */
    public static void check(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new RuntimeException("Password must be at least " + MIN_LENGTH + " characters");
        }
        if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new RuntimeException("Password must be at most " + MAX_BYTES + " characters");
        }
    }
}

package com.billapp.security;

/** Password rules, checked after the password has been decrypted. */
public final class PasswordRules {
    public static final int MIN_LENGTH = 8;
    /**
     * RSA-OAEP-2048 with SHA-256 encrypts at most 190 bytes; 64 characters always fit with the
     * nonce and JSON wrapping (even if every character needs escaping). NIST SP 800-63B asks
     * for at least 64 to be allowed.
     */
    public static final int MAX_LENGTH = 64;

    private PasswordRules() {}

    /** @throws RuntimeException (400 with this message) if the password breaks a rule. */
    public static void check(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw new RuntimeException("Password must be at least " + MIN_LENGTH + " characters");
        }
        if (password.length() > MAX_LENGTH) {
            throw new RuntimeException("Password must be at most " + MAX_LENGTH + " characters");
        }
    }
}

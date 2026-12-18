package com.billapp.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class PasswordRulesTest {

    @Test
    void acceptsEightToSeventyTwoBytes() {
        assertDoesNotThrow(() -> PasswordRules.check("a".repeat(8)));
        assertDoesNotThrow(() -> PasswordRules.check("a".repeat(72)));
    }

    @Test
    void rejectsTooShortOrNull() {
        assertThrows(RuntimeException.class, () -> PasswordRules.check("a".repeat(7)));
        assertThrows(RuntimeException.class, () -> PasswordRules.check(null));
    }

    @Test
    void rejectsMoreThanBcryptsSeventyTwoBytes() {
        assertThrows(RuntimeException.class, () -> PasswordRules.check("a".repeat(73)));
        // 40 characters but 80 bytes in UTF-8: BCrypt would ignore the last 8 bytes.
        assertThrows(RuntimeException.class, () -> PasswordRules.check("ü".repeat(40)));
    }
}

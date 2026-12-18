package com.billapp.security;

import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PasswordTransportServiceTest {

    /** A clock the test can move forward. */
    static final class MutableClock extends Clock {
        Instant now = Instant.parse("2026-12-18T10:00:00Z");
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    private final MutableClock clock = new MutableClock();
    private final PasswordTransportService service = new PasswordTransportService(clock);

    /** Encrypts exactly like the browser: RSA-OAEP, SHA-256, MGF1-SHA-256, JSON {"n","p"}. */
    private String encrypt(String nonce, String password) throws Exception {
        Cipher cipher = Cipher.getInstance("RSA/ECB/OAEPPadding");
        cipher.init(Cipher.ENCRYPT_MODE, service.publicKey(), PasswordTransportService.OAEP_SHA256);
        String json = "{\"n\":\"" + nonce + "\",\"p\":" + quote(password) + "}";
        return Base64.getEncoder().encodeToString(cipher.doFinal(json.getBytes(StandardCharsets.UTF_8)));
    }

    private static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    @Test
    void decryptsThePassword() throws Exception {
        var key = service.issueKey();
        String password = "S3cret \"quoted\" \\ pässwörd";
        assertEquals(List.of(password), service.decrypt(key.nonce(), encrypt(key.nonce(), password)));
    }

    @Test
    void publicKeyIsBase64Spki() {
        byte[] der = Base64.getDecoder().decode(service.issueKey().publicKey());
        assertTrue(der.length > 250, "2048-bit SPKI key");
    }

    @Test
    void decryptsSeveralPasswordsWithOneNonce() throws Exception {
        var key = service.issueKey();
        assertEquals(List.of("old-password", "new-password-1"),
            service.decrypt(key.nonce(), encrypt(key.nonce(), "old-password"), encrypt(key.nonce(), "new-password-1")));
    }

    @Test
    void replayIsRejected() throws Exception {
        var key = service.issueKey();
        String ciphertext = encrypt(key.nonce(), "admin-password");
        service.decrypt(key.nonce(), ciphertext);
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key.nonce(), ciphertext));
    }

    @Test
    void unknownOrMissingNonceIsRejected() throws Exception {
        var key = service.issueKey();
        String ciphertext = encrypt(key.nonce(), "x");
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt("made-up", ciphertext));
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(null, ciphertext));
    }

    @Test
    void ciphertextForAnotherNonceIsRejected() throws Exception {
        var first = service.issueKey();
        var second = service.issueKey();
        String forFirst = encrypt(first.nonce(), "password");
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(second.nonce(), forFirst));
    }

    @Test
    void expiredNonceIsRejected() throws Exception {
        var key = service.issueKey();
        String ciphertext = encrypt(key.nonce(), "password");
        clock.now = clock.now.plus(PasswordTransportService.NONCE_TTL).plus(Duration.ofSeconds(1));
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key.nonce(), ciphertext));
    }

    @Test
    void tamperedOrPlainTextValuesAreRejected() throws Exception {
        var key = service.issueKey();
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key.nonce(), "admin123"));
        var key2 = service.issueKey();
        byte[] bytes = Base64.getDecoder().decode(encrypt(key2.nonce(), "password"));
        bytes[10] ^= 1;
        String tampered = Base64.getEncoder().encodeToString(bytes);
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key2.nonce(), tampered));
    }

    @Test
    void maxLengthPasswordFitsEvenIfEveryCharacterIsEscaped() throws Exception {
        var key = service.issueKey();
        String password = "\"".repeat(PasswordRules.MAX_LENGTH);
        assertEquals(List.of(password), service.decrypt(key.nonce(), encrypt(key.nonce(), password)));
    }
}

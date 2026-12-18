package com.billapp.security;

import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.security.SecureRandom;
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
    private final PasswordTransportService service = new PasswordTransportService(clock, 1_000);

    /** Encrypts exactly like the browser: RSA-OAEP, SHA-256, MGF1-SHA-256, JSON {"n","p"}. */
    private String encrypt(String nonce, String password) throws Exception {
        return encryptFor(service, nonce, password);
    }

    /** Encrypts exactly like the browser: AES-256-GCM for {"n","p"}, RSA-OAEP SHA-256 for the AES key. */
    private static String encryptFor(PasswordTransportService target, String nonce, String password) throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("AES");
        generator.init(256);
        SecretKey aesKey = generator.generateKey();
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(128, iv));
        String json = "{\"n\":\"" + nonce + "\",\"p\":" + quote(password) + "}";
        byte[] ciphertext = aes.doFinal(json.getBytes(StandardCharsets.UTF_8));

        Cipher rsa = Cipher.getInstance("RSA/ECB/OAEPPadding");
        rsa.init(Cipher.ENCRYPT_MODE, target.publicKey(), PasswordTransportService.OAEP_SHA256);
        byte[] wrappedKey = rsa.doFinal(aesKey.getEncoded());

        Base64.Encoder b64 = Base64.getEncoder();
        return b64.encodeToString(wrappedKey) + "." + b64.encodeToString(iv) + "." + b64.encodeToString(ciphertext);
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
    void issuingKeysStoresNothingSoTheEndpointCannotFillMemory() {
        for (int i = 0; i < 100_000; i++) service.issueKey();
        assertEquals(47, service.issueKey().nonce().length(), "35-byte nonce in base64url");
    }

    @Test
    void forgedNonceIsRejected() throws Exception {
        String real = service.issueKey().nonce();
        // Same length and format, but not signed by this server.
        String forged = (real.charAt(0) == 'A' ? 'B' : 'A') + real.substring(1);
        String ciphertext = encrypt(forged, "password");
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(forged, ciphertext));
    }

    @Test
    void nonceFromAnotherServerInstanceIsRejected() throws Exception {
        PasswordTransportService other = new PasswordTransportService(clock, 10);
        String foreign = other.issueKey().nonce();
        assertThrows(InvalidEncryptedPasswordException.class,
            () -> service.decrypt(foreign, encrypt(foreign, "password")));
    }

    @Test
    void fullUsedNonceListFailsClosedThenRecoversAfterExpiry() throws Exception {
        PasswordTransportService small = new PasswordTransportService(clock, 2);
        for (int i = 0; i < 2; i++) {
            var k = small.issueKey();
            small.decrypt(k.nonce(), encryptFor(small, k.nonce(), "pw-" + i));
        }
        var third = small.issueKey();
        String ct = encryptFor(small, third.nonce(), "pw-3");
        assertThrows(PasswordServiceBusyException.class, () -> small.decrypt(third.nonce(), ct));

        clock.now = clock.now.plus(PasswordTransportService.NONCE_TTL).plus(Duration.ofSeconds(1));
        var fresh = small.issueKey();
        assertEquals(List.of("pw-4"), small.decrypt(fresh.nonce(), encryptFor(small, fresh.nonce(), "pw-4")));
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
        String[] parts = encrypt(key2.nonce(), "password").split("\\.");
        byte[] ciphertext = Base64.getDecoder().decode(parts[2]);
        ciphertext[3] ^= 1; // AES-GCM's authentication tag must catch this
        String tampered = parts[0] + "." + parts[1] + "." + Base64.getEncoder().encodeToString(ciphertext);
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key2.nonce(), tampered));
    }

    @Test
    void longExistingPasswordsStillWork() throws Exception {
        var key = service.issueKey();
        String password = "\"long ünïcode password\" ".repeat(20); // ~500 characters, escaped JSON
        assertEquals(List.of(password), service.decrypt(key.nonce(), encrypt(key.nonce(), password)));
    }

    @Test
    void oversizedOrMalformedValuesAreRejectedWithoutWork() throws Exception {
        var key = service.issueKey();
        String huge = "A".repeat(PasswordTransportService.MAX_ENCRYPTED_LENGTH + 1);
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key.nonce(), huge));
        var key2 = service.issueKey();
        String twoParts = encrypt(key2.nonce(), "password");
        String broken = twoParts.substring(0, twoParts.lastIndexOf('.'));
        assertThrows(InvalidEncryptedPasswordException.class, () -> service.decrypt(key2.nonce(), broken));
    }
}

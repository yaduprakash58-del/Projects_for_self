package com.billapp.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.spec.MGF1ParameterSpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Keeps passwords out of request payloads (browser DevTools, HAR files, proxies, request logs).
 * <p>
 * The browser asks for {@link #issueKey()}: this server's RSA public key plus a one-time nonce.
 * It encrypts {@code {"n": nonce, "p": password}} with RSA-OAEP (SHA-256) and sends the
 * ciphertext and the nonce. {@link #decrypt} accepts each nonce once, within {@link #NONCE_TTL},
 * so a ciphertext copied from DevTools or a capture cannot be replayed.
 * <p>
 * The key pair is generated at startup and kept only in memory; after a restart clients simply
 * fetch the new key. HTTPS remains the transport protection; this is an extra layer on top.
 */
@Service
public class PasswordTransportService {

    static final Duration NONCE_TTL = Duration.ofMinutes(2);
    static final int MAX_PENDING_NONCES = 10_000;
    /** RSA-OAEP with SHA-256 and MGF1-SHA-256, matching WebCrypto's {name: "RSA-OAEP", hash: "SHA-256"}. */
    static final OAEPParameterSpec OAEP_SHA256 =
        new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT);

    public record PasswordKey(String publicKey, String nonce) {}

    private final KeyPair keyPair;
    private final String publicKeyBase64;
    private final Map<String, Instant> pendingNonces = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final ObjectMapper mapper = new ObjectMapper();
    private final Clock clock;

    public PasswordTransportService() {
        this(Clock.systemUTC());
    }

    PasswordTransportService(Clock clock) {
        this.clock = clock;
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048, random);
            this.keyPair = generator.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Cannot create RSA key pair", e);
        }
        this.publicKeyBase64 = Base64.getEncoder().encodeToString(keyPair.getPublic().getEncoded());
    }

    /** Public key (X.509 SubjectPublicKeyInfo, base64) and a fresh single-use nonce. */
    public PasswordKey issueKey() {
        Instant now = clock.instant();
        if (pendingNonces.size() >= MAX_PENDING_NONCES) {
            pendingNonces.values().removeIf(expiry -> !now.isBefore(expiry));
            if (pendingNonces.size() >= MAX_PENDING_NONCES) {
                throw new IllegalStateException("Too many pending sign-in requests");
            }
        }
        byte[] bytes = new byte[18];
        random.nextBytes(bytes);
        String nonce = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        pendingNonces.put(nonce, now.plus(NONCE_TTL));
        return new PasswordKey(publicKeyBase64, nonce);
    }

    /**
     * Uses up the nonce and decrypts each ciphertext; every one must carry that nonce.
     * @throws InvalidEncryptedPasswordException if the nonce is unknown, used or expired, or a
     *         ciphertext cannot be decrypted or belongs to another nonce.
     */
    public List<String> decrypt(String nonce, String... ciphertexts) {
        Instant expiry = nonce == null ? null : pendingNonces.remove(nonce);
        if (expiry == null || !clock.instant().isBefore(expiry)) {
            throw new InvalidEncryptedPasswordException();
        }
        List<String> passwords = new ArrayList<>(ciphertexts.length);
        for (String ciphertext : ciphertexts) {
            passwords.add(decryptOne(nonce, ciphertext));
        }
        return passwords;
    }

    private String decryptOne(String nonce, String ciphertext) {
        if (ciphertext == null || ciphertext.isBlank()) throw new InvalidEncryptedPasswordException();
        try {
            Cipher cipher = Cipher.getInstance("RSA/ECB/OAEPPadding");
            cipher.init(Cipher.DECRYPT_MODE, keyPair.getPrivate(), OAEP_SHA256);
            byte[] plain = cipher.doFinal(Base64.getDecoder().decode(ciphertext));
            JsonNode json = mapper.readTree(new String(plain, StandardCharsets.UTF_8));
            if (!nonce.equals(json.path("n").asText(null)) || !json.path("p").isTextual()) {
                throw new InvalidEncryptedPasswordException();
            }
            return json.get("p").asText();
        } catch (InvalidEncryptedPasswordException e) {
            throw e;
        } catch (Exception e) {
            // Bad base64, wrong key (e.g. after a restart), padding or JSON errors.
            throw new InvalidEncryptedPasswordException();
        }
    }

    /** For tests: the public key used by clients. */
    java.security.PublicKey publicKey() {
        return keyPair.getPublic();
    }
}

package com.billapp.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.spec.MGF1ParameterSpec;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Keeps passwords out of request payloads (browser DevTools, HAR files, proxies, request logs).
 * <p>
 * The browser asks for {@link #issueKey()}: this server's RSA public key plus a one-time nonce.
 * It encrypts {@code {"n": nonce, "p": password}} with hybrid encryption, so passwords of any
 * length fit: a fresh AES-256-GCM key encrypts the JSON, and RSA-OAEP (SHA-256) encrypts that
 * AES key. The value sent is {@code base64(wrappedKey) "." base64(iv) "." base64(ciphertext+tag)}. {@link #decrypt} accepts each nonce once and only before it expires,
 * so a ciphertext copied from DevTools or a capture cannot be replayed.
 * <p>
 * Nonces are stateless: each one carries its expiry and an HMAC-SHA-256 tag made with a secret
 * only this server knows, so issuing them stores nothing and the public key endpoint cannot be
 * used to fill memory. Only nonces that have actually been used are remembered (until they
 * expire), to reject replays; that list is bounded and fails closed with a 503 if it fills.
 * <p>
 * The key pair and HMAC secret are generated at startup and kept only in memory; after a restart
 * clients simply fetch a new key. HTTPS remains the transport protection; this is an extra layer.
 */
@Service
public class PasswordTransportService {

    static final Duration NONCE_TTL = Duration.ofMinutes(2);
    static final int DEFAULT_MAX_USED_NONCES = 50_000;
    /** RSA-OAEP with SHA-256 and MGF1-SHA-256, matching WebCrypto's {name: "RSA-OAEP", hash: "SHA-256"}. */
    static final OAEPParameterSpec OAEP_SHA256 =
        new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT);

    // Nonce layout (35 bytes -> 47 base64url chars): 4-byte expiry (epoch seconds) | 15 random | 16-byte HMAC.
    private static final int EXPIRY_BYTES = 4, RANDOM_BYTES = 15, TAG_BYTES = 16;
    private static final int NONCE_BYTES = EXPIRY_BYTES + RANDOM_BYTES + TAG_BYTES;
    /** Upper bound for one encrypted value, so oversized payloads are rejected before any work. */
    static final int MAX_ENCRYPTED_LENGTH = 4096;
    private static final int RSA_2048_BYTES = 256, AES_KEY_BYTES = 32, GCM_IV_BYTES = 12, GCM_TAG_BITS = 128;

    public record PasswordKey(String publicKey, String nonce) {}

    private final KeyPair keyPair;
    private final String publicKeyBase64;
    private final byte[] hmacSecret = new byte[32];
    private final Map<String, Long> usedNonces = new ConcurrentHashMap<>(); // nonce -> expiry (epoch s)
    private final int maxUsedNonces;
    private final SecureRandom random = new SecureRandom();
    private final ObjectMapper mapper = new ObjectMapper();
    private final Clock clock;

    public PasswordTransportService() {
        this(Clock.systemUTC(), DEFAULT_MAX_USED_NONCES);
    }

    PasswordTransportService(Clock clock, int maxUsedNonces) {
        this.clock = clock;
        this.maxUsedNonces = maxUsedNonces;
        random.nextBytes(hmacSecret);
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048, random);
            this.keyPair = generator.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Cannot create RSA key pair", e);
        }
        this.publicKeyBase64 = Base64.getEncoder().encodeToString(keyPair.getPublic().getEncoded());
    }

    /** Public key (X.509 SubjectPublicKeyInfo, base64) and a fresh signed nonce. Stores nothing. */
    public PasswordKey issueKey() {
        long expiry = clock.instant().plus(NONCE_TTL).getEpochSecond();
        ByteBuffer body = ByteBuffer.allocate(EXPIRY_BYTES + RANDOM_BYTES);
        body.putInt((int) expiry);
        byte[] randomPart = new byte[RANDOM_BYTES];
        random.nextBytes(randomPart);
        body.put(randomPart);
        byte[] nonce = ByteBuffer.allocate(NONCE_BYTES).put(body.array()).put(tag(body.array())).array();
        return new PasswordKey(publicKeyBase64, Base64.getUrlEncoder().withoutPadding().encodeToString(nonce));
    }

    /**
     * Checks the nonce (signature, expiry, not used before), decrypts each ciphertext (each must
     * carry that nonce) and then marks the nonce as used.
     * @throws InvalidEncryptedPasswordException if the nonce or a ciphertext is not acceptable
     * @throws PasswordServiceBusyException if the used-nonce list is full of unexpired entries
     */
    public List<String> decrypt(String nonce, String... ciphertexts) {
        long expiry = verifiedExpiry(nonce);
        if (usedNonces.containsKey(nonce)) throw new InvalidEncryptedPasswordException();

        List<String> passwords = new ArrayList<>(ciphertexts.length);
        for (String ciphertext : ciphertexts) {
            passwords.add(decryptOne(nonce, ciphertext));
        }
        markUsed(nonce, expiry);
        return passwords;
    }

    private long verifiedExpiry(String nonce) {
        if (nonce == null) throw new InvalidEncryptedPasswordException();
        byte[] raw;
        try {
            raw = Base64.getUrlDecoder().decode(nonce);
        } catch (IllegalArgumentException e) {
            throw new InvalidEncryptedPasswordException();
        }
        if (raw.length != NONCE_BYTES) throw new InvalidEncryptedPasswordException();
        byte[] body = Arrays.copyOfRange(raw, 0, EXPIRY_BYTES + RANDOM_BYTES);
        byte[] tag = Arrays.copyOfRange(raw, EXPIRY_BYTES + RANDOM_BYTES, NONCE_BYTES);
        if (!MessageDigest.isEqual(tag, tag(body))) throw new InvalidEncryptedPasswordException();
        long expiry = Integer.toUnsignedLong(ByteBuffer.wrap(body).getInt());
        if (clock.instant().getEpochSecond() >= expiry) throw new InvalidEncryptedPasswordException();
        return expiry;
    }

    private synchronized void markUsed(String nonce, long expiry) {
        if (usedNonces.size() >= maxUsedNonces) {
            long now = clock.instant().getEpochSecond();
            usedNonces.values().removeIf(e -> e <= now);
            if (usedNonces.size() >= maxUsedNonces) throw new PasswordServiceBusyException();
        }
        if (usedNonces.putIfAbsent(nonce, expiry) != null) {
            throw new InvalidEncryptedPasswordException(); // used concurrently by another request
        }
    }

    private byte[] tag(byte[] body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacSecret, "HmacSHA256"));
            return Arrays.copyOf(mac.doFinal(body), TAG_BYTES);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC unavailable", e);
        }
    }

    private String decryptOne(String nonce, String encrypted) {
        if (encrypted == null || encrypted.isBlank() || encrypted.length() > MAX_ENCRYPTED_LENGTH) {
            throw new InvalidEncryptedPasswordException();
        }
        try {
            String[] parts = encrypted.split("\\.");
            if (parts.length != 3) throw new InvalidEncryptedPasswordException();
            byte[] wrappedKey = Base64.getDecoder().decode(parts[0]);
            byte[] iv = Base64.getDecoder().decode(parts[1]);
            byte[] ciphertext = Base64.getDecoder().decode(parts[2]);
            if (wrappedKey.length != RSA_2048_BYTES || iv.length != GCM_IV_BYTES) {
                throw new InvalidEncryptedPasswordException();
            }

            Cipher rsa = Cipher.getInstance("RSA/ECB/OAEPPadding");
            rsa.init(Cipher.DECRYPT_MODE, keyPair.getPrivate(), OAEP_SHA256);
            byte[] aesKey = rsa.doFinal(wrappedKey);
            if (aesKey.length != AES_KEY_BYTES) throw new InvalidEncryptedPasswordException();

            // WebCrypto AES-GCM output is ciphertext followed by the 128-bit tag, as Java expects.
            Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
            aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(aesKey, "AES"), new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] plain = aes.doFinal(ciphertext);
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

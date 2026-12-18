package com.billapp.security;

/** The encrypted password could not be accepted (expired/used nonce, wrong key, tampered data). */
public class InvalidEncryptedPasswordException extends RuntimeException {
    public InvalidEncryptedPasswordException() {
        super("This form has expired. Please try again.");
    }
}

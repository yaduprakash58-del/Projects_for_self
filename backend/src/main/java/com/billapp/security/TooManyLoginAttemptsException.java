package com.billapp.security;

/** Thrown when a username is temporarily blocked after repeated failed logins (HTTP 429). */
public class TooManyLoginAttemptsException extends RuntimeException {
    public TooManyLoginAttemptsException(long minutes) {
        super("Too many failed login attempts. Try again in " + minutes + " minute" + (minutes == 1 ? "" : "s") + ".");
    }
}

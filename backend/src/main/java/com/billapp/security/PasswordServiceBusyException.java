package com.billapp.security;

/** Too many recent password submissions to track safely (only under a large attack): retry soon. */
public class PasswordServiceBusyException extends RuntimeException {
    public PasswordServiceBusyException() {
        super("The service is busy. Please try again in a minute.");
    }
}

package com.billapp.service;

import com.billapp.dto.Dtos.LoginRequest;
import com.billapp.repository.UserRepository;
import com.billapp.security.JwtUtil;
import com.billapp.security.InvalidEncryptedPasswordException;
import com.billapp.security.LoginAttemptService;
import com.billapp.security.PasswordTransportService;
import com.billapp.security.TooManyLoginAttemptsException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String IP = "198.51.100.7";

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtUtil jwtUtil;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private LoginAttemptService loginAttemptService;
    @Mock private PasswordTransportService passwordTransportService;
    @InjectMocks private AuthService authService;

    private LoginRequest login(String username) {
        LoginRequest r = new LoginRequest();
        r.setUsername(username);
        r.setPassword("ENCRYPTED");
        r.setNonce("nonce-1");
        lenient().when(passwordTransportService.decrypt("nonce-1", "ENCRYPTED")).thenReturn(java.util.List.of("wrong-password"));
        return r;
    }

    @Test
    void replayedOrInvalidEncryptedPasswordIsCountedButNeverReachesThePasswordCheck() {
        LoginRequest r = login("admin");
        when(loginAttemptService.tryAcquire("admin", IP)).thenReturn(0L);
        when(passwordTransportService.decrypt("nonce-1", "ENCRYPTED")).thenThrow(new InvalidEncryptedPasswordException());

        assertThrows(InvalidEncryptedPasswordException.class, () -> authService.login(r, IP));
        verify(loginAttemptService).tryAcquire("admin", IP);
        verifyNoInteractions(authenticationManager);
    }

    @Test
    void throttledClientIsRejectedBeforeAnyDecryption() {
        when(loginAttemptService.tryAcquire("admin", IP)).thenReturn(5L);

        assertThrows(TooManyLoginAttemptsException.class, () -> authService.login(login("admin"), IP));
        verify(passwordTransportService, never()).decrypt(any(), any(String[].class));
    }

    @Test
    void decryptedPasswordIsWhatGetsAuthenticated() {
        when(loginAttemptService.tryAcquire("admin", IP)).thenReturn(0L);
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertThrows(BadCredentialsException.class, () -> authService.login(login("admin"), IP));
        verify(authenticationManager).authenticate(argThat(a -> "wrong-password".equals(a.getCredentials())));
    }

    @Test
    void attemptIsReservedBeforeThePasswordIsChecked() {
        when(loginAttemptService.tryAcquire("admin", IP)).thenReturn(0L);
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertThrows(BadCredentialsException.class, () -> authService.login(login("admin"), IP));

        InOrder order = inOrder(loginAttemptService, authenticationManager);
        order.verify(loginAttemptService).tryAcquire("admin", IP);
        order.verify(authenticationManager).authenticate(any());
        verify(loginAttemptService, never()).recordSuccess(any(), any());
    }

    @Test
    void failedLoginDoesNotQueryWhetherTheUserExists() {
        when(loginAttemptService.tryAcquire("nobody-123", IP)).thenReturn(0L);
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertThrows(BadCredentialsException.class, () -> authService.login(login("nobody-123"), IP));
        verifyNoInteractions(userRepository);
    }

    @Test
    void blockedAttemptIsRejectedBeforeThePasswordIsChecked() {
        when(loginAttemptService.tryAcquire("admin", IP)).thenReturn(12L);

        assertThrows(TooManyLoginAttemptsException.class, () -> authService.login(login("admin"), IP));
        verify(authenticationManager, never()).authenticate(any());
    }
}

package com.billapp.service;

import com.billapp.dto.Dtos.LoginRequest;
import com.billapp.repository.UserRepository;
import com.billapp.security.JwtUtil;
import com.billapp.security.LoginAttemptService;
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
    @InjectMocks private AuthService authService;

    private static LoginRequest login(String username) {
        LoginRequest r = new LoginRequest();
        r.setUsername(username);
        r.setPassword("wrong-password");
        return r;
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

package com.billapp.service;

import com.billapp.dto.Dtos.LoginRequest;
import com.billapp.repository.UserRepository;
import com.billapp.security.JwtUtil;
import com.billapp.security.LoginAttemptService;
import com.billapp.security.TooManyLoginAttemptsException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
    void failedLoginForExistingUserIsCounted() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));
        when(userRepository.existsByUsername("admin")).thenReturn(true);

        assertThrows(BadCredentialsException.class, () -> authService.login(login("admin")));
        verify(loginAttemptService).recordFailure("admin");
    }

    @Test
    void failedLoginForUnknownUserIsNotCounted() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));
        when(userRepository.existsByUsername("nobody-123")).thenReturn(false);

        assertThrows(BadCredentialsException.class, () -> authService.login(login("nobody-123")));
        verify(loginAttemptService, never()).recordFailure(any());
    }

    @Test
    void blockedUserIsRejectedBeforeCheckingThePassword() {
        when(loginAttemptService.minutesUntilUnblocked("admin")).thenReturn(12L);

        assertThrows(TooManyLoginAttemptsException.class, () -> authService.login(login("admin")));
        verify(authenticationManager, never()).authenticate(any());
    }
}

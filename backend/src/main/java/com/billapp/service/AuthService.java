package com.billapp.service;

import com.billapp.dto.Dtos.*;
import com.billapp.entity.User;
import com.billapp.repository.UserRepository;
import com.billapp.security.JwtUtil;
import com.billapp.security.LoginAttemptService;
import com.billapp.security.PasswordRules;
import com.billapp.security.PasswordTransportService;
import com.billapp.security.TooManyLoginAttemptsException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AuthService {

    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private AuthenticationManager authenticationManager;
    @Autowired private LoginAttemptService loginAttemptService;
    @Autowired private PasswordTransportService passwordTransportService;

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    /** Strips line breaks from user-supplied values before logging (prevents forged log lines). */
    private static String safe(String value) {
        return value == null ? "" : value.replaceAll("[\\r\\n\\t]", "_");
    }

    public AuthResponse login(LoginRequest request, String clientIp) {
        // Reserve the attempt first, so parallel guesses are counted and a throttled client
        // cannot make the server decrypt (or record used nonces) at all.
        long blockedMinutes = loginAttemptService.tryAcquire(request.getUsername(), clientIp);
        if (blockedMinutes > 0) {
            log.warn("Login throttled for user '{}' from {}", safe(request.getUsername()), safe(clientIp));
            throw new TooManyLoginAttemptsException(blockedMinutes);
        }

        // The password arrives encrypted with a one-time nonce; garbage or replays get a 400.
        String password = passwordTransportService.decrypt(request.getNonce(), request.getPassword()).get(0);
        try {
            authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getUsername(), password)
            );
        } catch (AuthenticationException e) {
            log.info("Failed login for user '{}' from {}", safe(request.getUsername()), safe(clientIp));
            throw e;
        }
        loginAttemptService.recordSuccess(request.getUsername(), clientIp);

        User user = userRepository.findByUsername(request.getUsername())
            .orElseThrow(() -> new RuntimeException("User not found"));

        UserDetails userDetails = org.springframework.security.core.userdetails.User.builder()
            .username(user.getUsername())
            .password(user.getPassword())
            .authorities(List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())))
            .build();

        String token = jwtUtil.generateToken(userDetails);

        return AuthResponse.builder()
            .token(token)
            .username(user.getUsername())
            .email(user.getEmail())
            .role(user.getRole().name())
            .build();
    }

    // Lets any authenticated user change their own password after verifying the current one.
    public void changePassword(String username, ChangePasswordRequest request) {
        User user = userRepository.findByUsername(username)
            .orElseThrow(() -> new RuntimeException("User not found"));

        List<String> passwords = passwordTransportService.decrypt(
            request.getNonce(), request.getCurrentPassword(), request.getNewPassword());
        String currentPassword = passwords.get(0);
        String newPassword = passwords.get(1);

        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new RuntimeException("Current password is incorrect");
        }
        PasswordRules.check(newPassword);

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
    }
}

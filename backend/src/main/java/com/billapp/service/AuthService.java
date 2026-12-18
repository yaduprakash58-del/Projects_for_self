package com.billapp.service;

import com.billapp.dto.Dtos.*;
import com.billapp.entity.User;
import com.billapp.repository.UserRepository;
import com.billapp.security.JwtUtil;
import com.billapp.security.LoginAttemptService;
import com.billapp.security.TooManyLoginAttemptsException;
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

    public AuthResponse login(LoginRequest request) {
        long blockedMinutes = loginAttemptService.minutesUntilUnblocked(request.getUsername());
        if (blockedMinutes > 0) {
            throw new TooManyLoginAttemptsException(blockedMinutes);
        }
        try {
            authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword())
            );
        } catch (AuthenticationException e) {
            // Count failures only for real accounts: guesses at made-up names can never
            // succeed, and counting them would let an attacker flood the tracker.
            if (userRepository.existsByUsername(request.getUsername())) {
                loginAttemptService.recordFailure(request.getUsername());
            }
            throw e;
        }
        loginAttemptService.recordSuccess(request.getUsername());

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

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new RuntimeException("Current password is incorrect");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }
}

package com.billapp.controller;

import com.billapp.dto.Dtos.*;
import com.billapp.entity.User;
import com.billapp.repository.UserRepository;
import com.billapp.security.PasswordTransportService;
import com.billapp.security.PasswordTransportService.PasswordKey;
import com.billapp.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired private AuthService authService;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordTransportService passwordTransportService;

    /** Public key and one-time nonce for encrypting a password before it is sent. Never cached. */
    @GetMapping("/password-key")
    public ResponseEntity<PasswordKey> passwordKey() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(passwordTransportService.issueKey());
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request,
                                              HttpServletRequest httpRequest) {
        // With server.forward-headers-strategy=native this is the real client IP behind Render's proxy.
        return ResponseEntity.ok(authService.login(request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal UserDetails userDetails,
                                               @Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(userDetails.getUsername(), request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public ResponseEntity<AuthResponse> me(@AuthenticationPrincipal UserDetails userDetails) {
        User user = userRepository.findByUsername(userDetails.getUsername())
            .orElseThrow(() -> new RuntimeException("User not found"));
        return ResponseEntity.ok(AuthResponse.builder()
            .username(user.getUsername())
            .email(user.getEmail())
            .role(user.getRole().name())
            .build());
    }
}

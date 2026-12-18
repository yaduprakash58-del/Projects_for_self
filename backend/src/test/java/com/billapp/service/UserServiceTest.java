package com.billapp.service;

import com.billapp.dto.Dtos.CreateUserRequest;
import com.billapp.dto.Dtos.UserResponse;
import com.billapp.entity.User;
import com.billapp.repository.UserRepository;
import com.billapp.security.InvalidEncryptedPasswordException;
import com.billapp.security.PasswordTransportService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private PasswordTransportService passwordTransportService;
    @InjectMocks private UserService userService;

    private static CreateUserRequest request(String role) {
        CreateUserRequest r = new CreateUserRequest();
        r.setUsername("sonu");
        r.setEmail("sonu@example.com");
        r.setPassword("ENCRYPTED");
        r.setNonce("nonce-1");
        r.setRole(role);
        return r;
    }

    @Test
    void replayedOrInvalidEncryptedPasswordCreatesNothing() {
        when(passwordTransportService.decrypt("nonce-1", "ENCRYPTED")).thenThrow(new InvalidEncryptedPasswordException());

        assertThrows(InvalidEncryptedPasswordException.class, () -> userService.createUser(request("USER")));
        verify(userRepository, never()).save(any());
    }

    @Test
    void tooShortPasswordIsRejectedAfterDecryption() {
        when(passwordTransportService.decrypt("nonce-1", "ENCRYPTED")).thenReturn(List.of("short"));

        RuntimeException e = assertThrows(RuntimeException.class, () -> userService.createUser(request("USER")));
        assertTrue(e.getMessage().contains("at least 8"), e.getMessage());
        verify(userRepository, never()).save(any());
    }

    @Test
    void savesOnlyTheHashOfTheDecryptedPassword() {
        when(passwordTransportService.decrypt("nonce-1", "ENCRYPTED")).thenReturn(List.of("correct-horse-battery"));
        when(passwordEncoder.encode("correct-horse-battery")).thenReturn("$2a$10$hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserResponse created = userService.createUser(request("admin"));

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertEquals("$2a$10$hash", saved.getValue().getPassword());
        assertNotEquals("ENCRYPTED", saved.getValue().getPassword());
        assertEquals("ADMIN", created.getRole());
        assertEquals("sonu", created.getUsername());
    }
}

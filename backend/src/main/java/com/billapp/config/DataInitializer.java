package com.billapp.config;

import com.billapp.entity.User;
import com.billapp.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Optional;

/**
 * Ensures an admin account exists.
 * - If APP_ADMIN_PASSWORD (app.admin.password) is set, the admin's password is set to it on startup.
 * - If it is not set, an existing admin is left untouched; on a fresh database a random
 *   password is generated and logged once so the first login is possible.
 */
@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @Value("${app.admin.password:}")
    private String configuredAdminPassword;

    @Override
    public void run(String... args) {
        boolean configured = configuredAdminPassword != null && !configuredAdminPassword.isBlank();
        Optional<User> existing = userRepository.findByUsername("admin");

        if (existing.isEmpty()) {
            String password = configured ? configuredAdminPassword : generatePassword();
            userRepository.save(User.builder()
                    .username("admin")
                    .email("admin@billapp.com")
                    .password(passwordEncoder.encode(password))
                    .role(User.Role.ADMIN)
                    .build());
            if (configured) {
                log.info("Admin user created with the password from APP_ADMIN_PASSWORD");
            } else {
                log.warn("Admin user created with generated password: {} (set APP_ADMIN_PASSWORD to choose your own)", password);
            }
        } else if (configured) {
            User admin = existing.get();
            if (!passwordEncoder.matches(configuredAdminPassword, admin.getPassword())) {
                admin.setPassword(passwordEncoder.encode(configuredAdminPassword));
                userRepository.save(admin);
                log.info("Admin password updated from APP_ADMIN_PASSWORD");
            }
        }
    }

    private static String generatePassword() {
        byte[] bytes = new byte[12];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

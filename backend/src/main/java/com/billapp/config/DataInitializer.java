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

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    // Initial password for the seeded admin, from the APP_ADMIN_PASSWORD env var.
    // If unset, a random password is generated and logged once.
    @Value("${app.admin.password:}")
    private String adminPassword;

    @Override
    public void run(String... args) {
        // Only seed on a fresh database. If the admin already exists, leave its
        // password untouched so it can be changed and the change persists across
        // restarts (previously this reset the password on every boot).
        if (userRepository.findByUsername("admin").isEmpty()) {
            boolean configured = adminPassword != null && !adminPassword.isBlank();
            String password = configured ? adminPassword : generatePassword();
            User admin = User.builder()
                    .username("admin")
                    .email("admin@billapp.com")
                    .password(passwordEncoder.encode(password))
                    .role(User.Role.ADMIN)
                    .build();
            userRepository.save(admin);
            if (configured) {
                log.info("Default admin created (username=admin) with the password from APP_ADMIN_PASSWORD");
            } else {
                log.warn("Default admin created (username=admin) with generated password: {} (change it after first login)", password);
            }
        }
    }

    private static String generatePassword() {
        byte[] bytes = new byte[12];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

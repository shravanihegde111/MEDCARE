package com.meditrack.service;

import com.meditrack.dto.ProfileUpdateDto;
import com.meditrack.dto.RegisterDto;
import com.meditrack.exception.ResourceNotFoundException;
import com.meditrack.model.User;
import com.meditrack.repository.UserRepository;
import com.meditrack.security.CustomUserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public User register(RegisterDto dto) {
        String normalizedEmail = dto.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("An account with this email already exists.");
        }

        User user = new User();
        user.setName(dto.getName().trim());
        user.setEmail(normalizedEmail);
        user.setPassword(passwordEncoder.encode(dto.getPassword()));
        user.setAge(dto.getAge());
        user.setGender(dto.getGender() != null && !dto.getGender().isBlank() ? dto.getGender().trim() : null);
        user.setRole("ROLE_USER");
        return userRepository.save(user);
    }

    @Transactional(readOnly = true)
    public User getCurrentUser(CustomUserDetails principal) {
        return userRepository.findById(principal.getUserId())
            .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found."));
    }

    @Transactional
    public User updateProfile(Long userId, ProfileUpdateDto dto) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        user.setName(dto.getName().trim());
        user.setAge(dto.getAge());
        user.setGender(cleanNullable(dto.getGender()));
        user.setBloodGroup(cleanNullable(dto.getBloodGroup()));
        user.setAllergies(cleanNullable(dto.getAllergies()));
        user.setChronicConditions(cleanNullable(dto.getChronicConditions()));
        return userRepository.save(user);
    }

    private String cleanNullable(String val) {
        return (val != null && !val.isBlank()) ? val.trim() : null;
    }
}

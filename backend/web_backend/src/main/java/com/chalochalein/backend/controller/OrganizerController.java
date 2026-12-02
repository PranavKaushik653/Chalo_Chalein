package com.chalochalein.backend.controller;

import com.chalochalein.backend.organizer.OrganizerProfile;
import com.chalochalein.backend.organizer.OrganizerProfileRepository;
import com.chalochalein.backend.organizer.OrganizerService;
import com.chalochalein.backend.user.AppUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/organizer")
@RequiredArgsConstructor
@CrossOrigin(origins = "*", allowedHeaders = "*", methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE, RequestMethod.OPTIONS})
public class OrganizerController {

    private final OrganizerService organizerService;
    private final OrganizerProfileRepository organizerProfileRepository;

    private UUID resolveUserId(AppUserDetails user, String headerUserId) {
        if (user != null && user.getId() != null) {
            return user.getId();
        }
        if (headerUserId != null && !headerUserId.isBlank()) {
            try {
                return UUID.fromString(headerUserId.trim());
            } catch (IllegalArgumentException ignored) {
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication or X-User-Id header required");
    }

    @PostMapping("/apply")
    public ResponseEntity<Map<String, String>> apply(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @Valid @RequestBody OrganizerService.ApplyRequest request
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        organizerService.apply(userId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Organizer verification request submitted"));
    }

    @GetMapping("/profile")
    public ResponseEntity<OrganizerProfile> profile(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        return organizerProfileRepository.findById(userId)
                .map(ResponseEntity::ok)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Organizer profile not found"));
    }

    @GetMapping("/list")
    public ResponseEntity<List<OrganizerService.OrganizerRow>> list(@RequestParam(required = false, defaultValue = "PENDING") String status) {
        return ResponseEntity.ok(organizerService.list(status));
    }
}

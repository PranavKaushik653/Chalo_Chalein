package com.chalochalein.backend.controller;

import com.chalochalein.backend.organizer.OrganizerProfile;
import com.chalochalein.backend.organizer.OrganizerProfileRepository;
import com.chalochalein.backend.organizer.OrganizerService;
import com.chalochalein.backend.user.AppUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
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

    @PostMapping("/apply")
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER')")
    public ResponseEntity<Map<String, String>> apply(
            @AuthenticationPrincipal AppUserDetails user,
            @Valid @RequestBody OrganizerService.ApplyRequest request
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        organizerService.apply(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Organizer verification request submitted"));
    }

    @GetMapping("/profile")
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<OrganizerProfile> profile(@AuthenticationPrincipal AppUserDetails user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return organizerProfileRepository.findById(user.getId())
                .map(ResponseEntity::ok)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Organizer profile not found"));
    }

    @GetMapping("/list")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<OrganizerService.OrganizerRow>> list(@RequestParam(required = false, defaultValue = "PENDING") String status) {
        return ResponseEntity.ok(organizerService.list(status));
    }
}

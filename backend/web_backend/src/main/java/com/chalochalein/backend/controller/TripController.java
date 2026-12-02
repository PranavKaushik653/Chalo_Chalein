package com.chalochalein.backend.controller;

import com.chalochalein.backend.trip.TripService;
import com.chalochalein.backend.user.AppUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/trips")
@RequiredArgsConstructor
@CrossOrigin(origins = "*", allowedHeaders = "*", methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE, RequestMethod.OPTIONS})
public class TripController {

    private final TripService tripService;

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

    @GetMapping
    public ResponseEntity<TripService.TripPage> search(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Integer maxPrice,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false, defaultValue = "date_asc") String sort,
            @RequestParam(required = false, defaultValue = "0") int page,
            @RequestParam(required = false, defaultValue = "12") int size
    ) {
        return ResponseEntity.ok(tripService.search(q, category, maxPrice, from, to, sort, page, size));
    }

    @GetMapping("/{slug}")
    public ResponseEntity<TripService.TripDetail> detail(@PathVariable String slug) {
        return ResponseEntity.ok(tripService.detail(slug));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @Valid @RequestBody TripService.TripRequest request
    ) {
        UUID organizerId = resolveUserId(user, headerUserId);
        UUID tripId = tripService.create(organizerId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("tripId", tripId, "message", "Trip draft created successfully"));
    }

    @GetMapping("/mine")
    public ResponseEntity<List<TripService.OwnTrip>> mine(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID organizerId = resolveUserId(user, headerUserId);
        return ResponseEntity.ok(tripService.mine(organizerId));
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<Map<String, String>> submit(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID organizerId = resolveUserId(user, headerUserId);
        tripService.submit(organizerId, id);
        return ResponseEntity.ok(Map.of("message", "Trip submitted for review"));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<Map<String, String>> cancel(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID organizerId = resolveUserId(user, headerUserId);
        tripService.cancel(organizerId, id);
        return ResponseEntity.ok(Map.of("message", "Trip cancelled successfully"));
    }

    @GetMapping("/{id}/roster")
    public ResponseEntity<List<TripService.RosterRow>> roster(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID organizerId = resolveUserId(user, headerUserId);
        return ResponseEntity.ok(tripService.roster(organizerId, id));
    }

    @GetMapping("/admin/pending")
    public ResponseEntity<List<TripService.PendingTrip>> pendingReview() {
        return ResponseEntity.ok(tripService.pendingReview());
    }

    @PostMapping("/admin/{id}/approve")
    public ResponseEntity<Map<String, String>> approve(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID adminId = resolveUserId(user, headerUserId);
        tripService.approve(id, adminId);
        return ResponseEntity.ok(Map.of("message", "Trip published successfully"));
    }

    @PostMapping("/admin/{id}/reject")
    public ResponseEntity<Map<String, String>> reject(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID adminId = resolveUserId(user, headerUserId);
        tripService.rejectToDraft(id, adminId);
        return ResponseEntity.ok(Map.of("message", "Trip returned to draft"));
    }
}

package com.chalochalein.backend.controller;

import com.chalochalein.backend.trip.TripService;
import com.chalochalein.backend.user.AppUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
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
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<Map<String, Object>> create(
            @AuthenticationPrincipal AppUserDetails user,
            @Valid @RequestBody TripService.TripRequest request
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UUID tripId = tripService.create(user.getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("tripId", tripId, "message", "Trip draft created successfully"));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAnyRole('ORGANISER','ADMIN')")
    public ResponseEntity<List<TripService.OwnTrip>> mine(@AuthenticationPrincipal AppUserDetails user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return ResponseEntity.ok(tripService.mine(user.getId()));
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAnyRole('ORGANISER','ADMIN')")
    public ResponseEntity<Map<String, String>> submit(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        tripService.submit(user.getId(), id);
        return ResponseEntity.ok(Map.of("message", "Trip submitted for review"));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ORGANISER','ADMIN')")
    public ResponseEntity<Map<String, String>> cancel(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        tripService.cancel(user.getId(), id);
        return ResponseEntity.ok(Map.of("message", "Trip cancelled successfully"));
    }

    @GetMapping("/{id}/roster")
    @PreAuthorize("hasAnyRole('ORGANISER','ADMIN')")
    public ResponseEntity<List<TripService.RosterRow>> roster(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return ResponseEntity.ok(tripService.roster(user.getId(), id));
    }

    @GetMapping("/admin/pending")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<TripService.PendingTrip>> pendingReview() {
        return ResponseEntity.ok(tripService.pendingReview());
    }

    @PostMapping("/admin/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> approve(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        tripService.approve(id, user.getId());
        return ResponseEntity.ok(Map.of("message", "Trip published successfully"));
    }

    @PostMapping("/admin/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> reject(
            @PathVariable UUID id,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        tripService.rejectToDraft(id, user.getId());
        return ResponseEntity.ok(Map.of("message", "Trip returned to draft"));
    }
}

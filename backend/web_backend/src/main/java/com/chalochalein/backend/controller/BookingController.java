package com.chalochalein.backend.controller;

import com.chalochalein.backend.booking.BookingService;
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
@RequestMapping("/api/bookings")
@RequiredArgsConstructor
@CrossOrigin(origins = "*", allowedHeaders = "*", methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE, RequestMethod.OPTIONS})
public class BookingController {

    private final BookingService bookingService;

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

    @PostMapping("/hold")
    public ResponseEntity<BookingService.BookingView> hold(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody BookingService.HoldRequest request
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            idempotencyKey = UUID.randomUUID().toString();
        }
        BookingService.BookingView view = bookingService.hold(userId, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(view);
    }

    @GetMapping("/mine")
    public ResponseEntity<List<BookingService.BookingView>> mine(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        return ResponseEntity.ok(bookingService.mine(userId));
    }

    @GetMapping("/{ref}")
    public ResponseEntity<BookingService.BookingView> getBooking(
            @PathVariable String ref,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        return ResponseEntity.ok(bookingService.one(userId, ref));
    }

    @PostMapping("/{ref}/release")
    public ResponseEntity<Map<String, String>> releaseHold(
            @PathVariable String ref,
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "X-User-Id", required = false) String headerUserId
    ) {
        UUID userId = resolveUserId(user, headerUserId);
        bookingService.releaseHold(userId, ref);
        return ResponseEntity.ok(Map.of("message", "Seat hold released successfully"));
    }
}

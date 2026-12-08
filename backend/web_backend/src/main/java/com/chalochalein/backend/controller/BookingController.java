package com.chalochalein.backend.controller;

import com.chalochalein.backend.booking.BookingService;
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
@RequestMapping("/api/bookings")
@RequiredArgsConstructor
@CrossOrigin(origins = "*", allowedHeaders = "*", methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE, RequestMethod.OPTIONS})
public class BookingController {

    private final BookingService bookingService;

    @PostMapping
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<BookingService.BookingView> create(
            @AuthenticationPrincipal AppUserDetails user,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody BookingService.BookingRequest request
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            idempotencyKey = UUID.randomUUID().toString();
        }
        BookingService.BookingView view = bookingService.book(user.getId(), idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(view);
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<List<BookingService.BookingView>> mine(@AuthenticationPrincipal AppUserDetails user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return ResponseEntity.ok(bookingService.mine(user.getId()));
    }

    @GetMapping("/{ref}")
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<BookingService.BookingView> getBooking(
            @PathVariable String ref,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return ResponseEntity.ok(bookingService.one(user.getId(), ref));
    }

    @PostMapping("/{ref}/cancel")
    @PreAuthorize("hasAnyRole('TRAVELLER','ORGANISER','ADMIN')")
    public ResponseEntity<Map<String, String>> cancelBooking(
            @PathVariable String ref,
            @AuthenticationPrincipal AppUserDetails user
    ) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        bookingService.cancelBooking(user.getId(), ref);
        return ResponseEntity.ok(Map.of("message", "Booking cancelled successfully"));
    }
}

package com.chalochalein.backend.booking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class BookingService {

    private static final int MAX_LIVE_BOOKINGS = 2;
    private static final SecureRandom RNG = new SecureRandom();
    private static final String REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;

    public record Attendee(
            @NotBlank @Size(max = 100) String fullName,
            @NotBlank @Pattern(regexp = "^\\+?[0-9]{10,15}$") String phone,
            @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 100) String emergencyContactName,
            @NotBlank @Pattern(regexp = "^\\+?[0-9]{10,15}$") String emergencyContactPhone) {}

    public record BookingRequest(
            @NotBlank @Size(max = 120) String tripSlug,
            @Min(1) @Max(6) int seats,
            @NotEmpty @Size(max = 6) List<@Valid Attendee> attendees) {}

    public record BookingView(String bookingRef, String status, String tripSlug, String tripTitle, LocalDate startDate,
                              int seats, long totalInr, OffsetDateTime createdAt) {}

    private record TripRef(UUID id, UUID organizerId) {}

    private static final String VIEW_SQL = """
            SELECT b.booking_ref, b.status, t.slug, t.title, t.start_date, b.seats, b.total_paise, b.created_at
            FROM bookings b JOIN trips t ON t.id = b.trip_id
            """;

    private static final RowMapper<BookingView> VIEW = (rs, i) -> new BookingView(
            rs.getString("booking_ref"), rs.getString("status"), rs.getString("slug"), rs.getString("title"),
            rs.getObject("start_date", LocalDate.class), rs.getInt("seats"),
            rs.getLong("total_paise") / 100, rs.getObject("created_at", OffsetDateTime.class));

    // ---------- book (full payment upfront) ----------
    public BookingView book(UUID userId, String idempotencyKey, BookingRequest req) {
        if (idempotencyKey == null || !idempotencyKey.matches("^[A-Za-z0-9-]{16,64}$")) {
            throw bad("A valid Idempotency-Key header is required");
        }
        if (req.attendees().size() != req.seats()) throw bad("Provide exactly one attendee per seat");
        try {
            return tx.execute(status -> doBook(userId, idempotencyKey, req));
        } catch (DuplicateKeyException e) {
            return findByIdempotency(userId, idempotencyKey).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.CONFLICT, "You already have a booking for this trip"));
        }
    }

    private BookingView doBook(UUID userId, String key, BookingRequest req) {
        jdbc.sql("SET LOCAL lock_timeout = '2s'").update();

        Optional<BookingView> replay = findByIdempotency(userId, key);
        if (replay.isPresent()) return replay.get();

        Long live = jdbc.sql("""
                SELECT count(*) FROM bookings
                WHERE user_id = :u AND status = 'CONFIRMED'""")
                .param("u", userId).query(Long.class).single();
        if (live >= MAX_LIVE_BOOKINGS) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "You already have the maximum number of active bookings");
        }

        TripRef trip = jdbc.sql("SELECT id, organizer_id FROM trips WHERE slug = :s AND status = 'PUBLISHED'")
                .param("s", req.tripSlug())
                .query((rs, i) -> new TripRef(rs.getObject("id", UUID.class), rs.getObject("organizer_id", UUID.class)))
                .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Trip not found"));
        if (trip.organizerId().equals(userId)) throw bad("You cannot book your own trip");

        int booked = bookSeats(trip.id(), req.seats());
        if (booked == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Not enough seats left");

        UUID bookingId = jdbc.sql("""
                INSERT INTO bookings (booking_ref, trip_id, user_id, seats, status, price_paise,
                                      total_paise, idempotency_key)
                SELECT :ref, t.id, :user, :seats, 'CONFIRMED', t.price_paise,
                       t.price_paise * :seats, :key
                FROM trips t WHERE t.id = :tripId
                RETURNING id""")
                .param("ref", newRef()).param("user", userId).param("seats", req.seats())
                .param("key", key).param("tripId", trip.id())
                .query((rs, i) -> rs.getObject(1, UUID.class)).single();

        for (Attendee a : req.attendees()) {
            jdbc.sql("""
                    INSERT INTO booking_attendees (booking_id, full_name, phone, email, emergency_contact_name, emergency_contact_phone)
                    VALUES (:b, :n, :p, :e, :en, :ep)""")
                    .param("b", bookingId).param("n", a.fullName().trim()).param("p", a.phone()).param("e", a.email())
                    .param("en", a.emergencyContactName().trim()).param("ep", a.emergencyContactPhone()).update();
        }
        event(bookingId, null, "CONFIRMED", "USER", userId, "booking confirmed (full payment)");
        return jdbc.sql(VIEW_SQL + "WHERE b.id = :id").param("id", bookingId).query(VIEW).single();
    }

    /** Atomic seat check-and-write. Postgres re-checks the WHERE after waiting for the row lock. */
    private int bookSeats(UUID tripId, int n) {
        return jdbc.sql("""
                UPDATE trips SET seats_booked = seats_booked + :n, updated_at = now()
                WHERE id = :id AND status = 'PUBLISHED'
                  AND start_date - booking_cutoff_days > CAST((now() AT TIME ZONE 'Asia/Kolkata') AS date)
                  AND seats_booked + :n <= total_seats""")
                .param("n", n).param("id", tripId).update();
    }

    // ---------- read ----------
    public List<BookingView> mine(UUID userId) {
        return jdbc.sql(VIEW_SQL + "WHERE b.user_id = :u ORDER BY b.created_at DESC").param("u", userId).query(VIEW).list();
    }

    public BookingView one(UUID userId, String ref) {
        return jdbc.sql(VIEW_SQL + "WHERE b.booking_ref = :r AND b.user_id = :u")
                .param("r", ref).param("u", userId).query(VIEW).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));
    }

    private Optional<BookingView> findByIdempotency(UUID userId, String key) {
        return jdbc.sql(VIEW_SQL + "WHERE b.user_id = :u AND b.idempotency_key = :k")
                .param("u", userId).param("k", key).query(VIEW).optional();
    }

    // ---------- cancel a booking ----------
    public void cancelBooking(UUID userId, String ref) {
        tx.executeWithoutResult(status -> {
            var row = jdbc.sql("""
                    UPDATE bookings SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = 'USER',
                           cancel_reason = 'cancelled by traveller', updated_at = now()
                    WHERE booking_ref = :ref AND user_id = :u AND status = 'CONFIRMED'
                    RETURNING id, trip_id, seats""")
                    .param("ref", ref).param("u", userId)
                    .query((rs, i) -> new Object[]{
                            rs.getObject("id", UUID.class),
                            rs.getObject("trip_id", UUID.class),
                            rs.getInt("seats")
                    })
                    .optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No confirmed booking with that reference"));
            jdbc.sql("UPDATE trips SET seats_booked = seats_booked - :n, updated_at = now() WHERE id = :t")
                    .param("n", row[2]).param("t", row[1]).update();
            event((UUID) row[0], "CONFIRMED", "CANCELLED", "USER", userId, "booking cancelled");
        });
    }

    // ---------- expiry sweeper (kept for safety, runs rarely) ----------
    @Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
    public void sweepStaleBookings() {
        // No-op: bookings are CONFIRMED on payment, nothing to expire.
        // Retained so the @Scheduled method exists if ops want to repurpose it.
    }

    // ---------- helpers ----------
    private void event(UUID bookingId, String from, String to, String actorType, UUID actorId, String note) {
        jdbc.sql("""
                INSERT INTO booking_events (booking_id, from_status, to_status, actor_type, actor_id, note)
                VALUES (:b, :f, :t, :at, :ai, :n)""")
                .param("b", bookingId).param("f", from).param("t", to).param("at", actorType)
                .param("ai", actorId).param("n", note).update();
    }

    private static String newRef() {
        StringBuilder sb = new StringBuilder("CC");
        for (int i = 0; i < 8; i++) sb.append(REF_ALPHABET.charAt(RNG.nextInt(REF_ALPHABET.length())));
        return sb.toString();
    }

    private ResponseStatusException bad(String m) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, m); }
}

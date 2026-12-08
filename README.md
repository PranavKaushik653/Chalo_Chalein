# Chalo Chalein

**A platform for discovering and booking group travel packages in India, with an AI assistant that helps you pick the right trip.**

Group trips for young travellers are mostly sold through Instagram pages and DMs, so comparing options is slow and paying a stranger by UPI is risky. Chalo Chalein puts verified organisers and their trips in one place, lets travellers lock a seat with a small token, and gives organisers tools to manage seats and guest lists.

> **Status: in active development.** The marketplace UI and AI assistant work as a demo. The production backend (accounts, trips, bookings, seat locking) is being built, and payments come last. See [Status](#status).

## What it does

**Travellers**
- Browse upcoming trips and filter by vibe, budget and dates
- Lock a seat with a small token payment, then pay the balance before departure
- Track bookings and see trip details and itineraries
- Ask the AI assistant for trip suggestions in plain English

**Organisers**
- Apply to become a verified organiser
- List trip batches with seats, price and token amount
- See live seat counts and guest rosters for their own trips

**Admins**
- Verify organisers and review trips before they go live

## The AI assistant

You describe what you want, for example *"2 of us, under ₹8,000 each, trekking in November"*, and the assistant recommends matching trips from the live listings.

- It uses **tool calling**: Gemini picks a tool, our code searches the database, and the answer is written only from those results, so it can't invent prices or seats.
- It runs as a **separate internal service** that can read only a read-only view of published trips, never user or booking data.
- It **cannot book or pay**. It finds trips and sends you to the trip page, where you confirm. Money and irreversible actions stay behind login, CSRF protection and your own click.
- Trip text written by organisers is treated as untrusted data, so links, phone numbers and handles are blocked from listings and stripped from replies.

## How seat booking works

Seats can't be oversold. Each trip has `total_seats`, `seats_held` and `seats_booked`. A hold is one atomic SQL statement that adds seats to `seats_held` only if there is still room, so two people clicking the last seat at once can't both win. Holds last 10 minutes, a scheduled job releases abandoned ones, and a database constraint is the final safety net. A seat becomes booked only after a verified payment webhook (payments are the last milestone).

## Architecture

```mermaid
flowchart LR
    B["Browser"] --> BE["backend<br/>Spring Boot, port 8080"]
    BE --> DB[("PostgreSQL")]
    BE -->|"internal call"| AG["ai_agent<br/>Spring AI, port 8081"]
    AG -->|"read-only views"| DB
    AG <--> GM(("Gemini"))
```

The browser talks only to `backend`. The backend handles login, roles and booking rules, and forwards assistant messages to `ai_agent`.

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, JDBC |
| Database | PostgreSQL 16 with Flyway migrations |
| AI | Spring AI with Google Gemini (tool calling) |
| Frontend | HTML, CSS, JavaScript (Thymeleaf pages planned) |
| Local infra | Docker Compose |

## Repository structure

```
Chalo_Chalein/
├── docker-compose.yml        Postgres for local development
├── frontend/                 current UI (demo data in the browser)
├── backend/web_backend/      main Spring Boot application
│   └── src/main/
│       ├── java/com/chalochalein/backend/
│       │   ├── config/ common/ user/ organizer/ trip/ booking/ controller/
│       └── resources/db/migration/    Flyway SQL migrations
└── ai_agent/                 separate AI assistant service
```

## Run it locally

**Prerequisites:** JDK 21 or newer, Docker Desktop, Git, and a free [Gemini API key](https://aistudio.google.com/apikey).

**1. Database.** In the repo root, create a `.env` file with `DB_PASSWORD=choose_a_password`, then:

```bash
docker compose up -d
```

Postgres listens on `localhost:5433`.

**2. Backend.** Set `DB_PASSWORD` in your environment or IDE run configuration, then:

```bash
cd backend/web_backend
./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run
```

Flyway creates the tables on first start. The backend runs on http://localhost:8080.

**3. AI assistant** (optional, separate terminal):

```bash
cd ai_agent
export GEMINI_API_KEY=your_key
./mvnw spring-boot:run
```

**4. Frontend demo:**

```bash
cd frontend
python -m http.server 5500
```

Never commit `.env` or API keys.

## Status

| Area | State |
| :--- | :--- |
| Marketplace UI (browse, trip details, dashboards, host a trip) | Working demo, data stored in the browser |
| Database schema and Flyway migrations | Done |
| Accounts, login and role-based access | In progress |
| Trips: create, review, publish | In progress |
| Seat holds, expiry and concurrency test | Built, being verified |
| AI assistant | Working as a demo, moving to read from the real database |
| Server-rendered pages replacing the demo UI | Planned |
| Payments, webhooks, refunds, organiser payouts | Planned (last) |

## Roadmap

1. Finish accounts, roles and trip management
2. Verify seat locking under load
3. Connect the AI service to the database views and put it behind the backend
4. Replace the demo UI with server-rendered pages that use real data
5. Security hardening and CI checks
6. Payments with escrow-style holding of funds

## Author

**Pranav Kaushik**, backend engineer, building Chalo Chalein.

# BillApp — project guide for Claude

BillApp is an invoice management app: admins create bills with line items, track their
status, download them as PDF, email them to customers and share them via WhatsApp.
Read this file before reviewing or changing code.

## Architecture

| Part | Tech | Where it runs |
|---|---|---|
| Backend | Java 17, Spring Boot 3.2, Spring Security (JWT, stateless), Spring Data JPA / Hibernate 6, iText 5 (PDF), Spring Mail | Render (Docker, free plan — slow CPU, ~3–4 min startup) |
| Frontend | React 18, Vite 5, MUI 5, axios, react-router 6, react-toastify | Vercel (`projects-for-self-mvfy`) |
| Database | PostgreSQL on Nile (`eu-central-1`, Postgres 15) — migrated from Supabase | managed |

### Backend layout (`backend/src/main/java/com/billapp/`)
- `controller/` — REST endpoints under `/api/auth`, `/api/bills`, `/api/users`. Write
  operations on bills and all of `/api/users` are `@PreAuthorize("hasRole('ADMIN')")`.
- `service/` — business logic. `BillService` (CRUD, totals, dashboard, WhatsApp link),
  `PdfService`, `EmailService`, `AuthService`, `UserService`.
- `entity/` — `User`, `Bill` (`items` is `@OneToMany(..., fetch = EAGER)`), `BillItem`.
- `dto/Dtos.java` — all request/response DTOs in one file. Controllers return DTOs, never entities.
- `security/` — `JwtAuthFilter`, `JwtUtil`, `UserDetailsServiceImpl`.
- `config/` — `SecurityConfig` (CORS, 401 entry point), `GlobalExceptionHandler`, `DataInitializer`.

### Frontend layout (`frontend/src/`)
- Entry is `main.jsx` → `App.jsx`. **Only the `.jsx` files are used.** Each `.js` file next
  to a `.jsx` file is a stale duplicate; changes must go into the `.jsx` file.
- `api/index.jsx` — the single axios instance; adds the JWT and handles 401 by logging out.
- `context/AuthContext.jsx` — auth state, token in `localStorage`.
- `pages/` — auth, bills (list / form / detail), dashboard, users.

### Key flows
- **Auth:** login returns a JWT (24 h). The frontend stores it and sends `Authorization: Bearer`.
  Missing/expired token → 401 → frontend clears storage and redirects to `/login`.
- **Bill create/update:** `BillService` maps the request, recomputes every item's
  `totalPrice` and the bill's `subtotal → discount → tax → totalAmount` with `BigDecimal`,
  scale 2, `HALF_UP`. Bill numbers are `BILL0001`… from `MAX(bill_number) + 1`.
- **PDF / email / WhatsApp:** PDF built in memory by `PdfService`, attached by `EmailService`;
  WhatsApp uses a `wa.me` link with the default country code `91`.

### Configuration and secrets
- All secrets come from environment variables: `SPRING_DATASOURCE_URL`,
  `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `APP_JWT_SECRET`,
  `APP_ADMIN_PASSWORD`, `MAIL_*`. Never commit real values (`.env` is git-ignored;
  `.env.example` is the template).
- `DataInitializer` only seeds the `admin` user on an empty database; it must never
  overwrite an existing password.
- Schema is managed by Hibernate `ddl-auto=update`. **Nile does not support `setval`,
  `nextval()` calls or `ALTER SEQUENCE`** — schema or migration changes must not rely on them.

## Code review guidelines

When reviewing a pull request, first read the changed files *and* the code they call or
are called by, so comments reflect how this app actually works. Then review in these areas,
using the labels below in each comment.

### 1. `[Optimization]` — database and network
- N+1 queries: loops calling repositories, lazy relations touched per row, `mapToResponse`
  on large lists.
- Loading whole tables to count or sum (e.g. `findAll()` then streaming) — prefer
  `COUNT` / `SUM` / `GROUP BY` queries or projections.
- `FetchType.EAGER` collections loaded where they are not needed; missing pagination on list
  endpoints; missing indexes for new query filters.
- Frontend: repeated API calls, calls inside render, missing dependency arrays in `useEffect`,
  re-fetching data the page already has.

### 2. `[Efficiency]` — algorithms and work done
- Repeated passes over the same collection that could be one pass; work inside loops that
  can be hoisted; unnecessary object/string building.
- Blocking work on request threads (SMTP, PDF generation for many bills) that should be
  bounded or async.
- React: expensive computations on every render without `useMemo`, unstable callbacks
  causing re-renders of large lists.

### 3. `[Reuse]` — duplication and structure
- Duplicated logic that already exists (e.g. item mapping duplicated between `createBill`
  and `updateBill`; total calculation must stay in `calculateTotals`).
- New helpers that duplicate Spring, Lombok, MUI or JDK features.
- Changes made to a stale `.js` frontend file instead of the `.jsx` file, or a fix applied to
  only one of the two.
- Business logic in controllers or React components that belongs in a service / `api/`.

### 4. `[Edge case]` — correctness on unusual input
- `null` / empty: optional fields, empty `items` list, blank phone or email, missing dates.
- Money: always `BigDecimal` with scale 2 and `HALF_UP`; never `double`. Negative quantities,
  prices or discounts; discount larger than subtotal; tax rate outside 0–100.
- Concurrency: two bills created at once can get the same `BILL####` number (`MAX + 1`);
  updates racing deletes.
- `Optional.orElseThrow()` without a message, `RuntimeException("…not found")` — check the
  HTTP status the client actually gets from `GlobalExceptionHandler`.
- Security: endpoints missing `@PreAuthorize`, users reading other users' data, secrets or
  passwords in code, logs or responses, CORS changes, JWT validation changes.
- Frontend: loading/error states, double submits, 401/403 handling, date/time-zone handling.

### 5. `[Memory]` — resource use
- Unbounded lists held in memory (all bills, all items) — the Render instance is small.
- Large `byte[]` (PDFs, attachments) kept longer than needed or built for many bills at once.
- Streams, connections and `ByteArrayOutputStream`s not closed; missing try-with-resources.
- Caches or static collections that grow without limit.
- Frontend: listeners, intervals or subscriptions not cleaned up in `useEffect` returns;
  large state objects copied on every keystroke.

### How to write review comments
- Comment only on lines changed in the pull request; mention pre-existing problems only
  when the change makes them worse.
- Each comment: the label, the problem in one sentence, the concrete impact
  (what input or load breaks it), and a suggested fix — a code snippet when it is short.
- Prioritise: **High** (bug, security, data loss), **Medium** (performance or memory under
  realistic load), **Low** (reuse/cleanup). Prefix the comment with the priority.
- Do not comment on formatting, naming taste or import order. Prefer a few accurate,
  high-value comments over many small ones (at most ~15 inline comments).
- Finish with one summary comment: what the PR does, a table of findings by label and
  priority, and anything that should be tested manually.

# AttendDesk API

Express 5, Mongoose, MongoDB, Zod, JWT cookies, bcryptjs, Luxon and PDFKit. This repository is the API for the [AttendDesk React frontend](https://github.com/gaganiwaduwadeniya/AttendDeskFrontend). Each repository has its own npm lockfile. No parent project is required.

## Start from a fresh clone

Use Node.js 22.23.2 with npm. Use an isolated MongoDB Atlas cluster or replica set with a named database. A standalone MongoDB server cannot run the attendance transactions. See [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/).

1. Clone this repo and the frontend into sibling folders. From this API directory run `npm ci`.
2. Create a private `.env` based on `.env.example` if none exists. Fill in the settings below. Use an isolated development database with access to read, write and create indexes. Limit network access to the intended clients.
3. For a new database set the two seed variables. Run `npm run seed`. Remove the seed variables after the first successful run. If the admin email exists the script skips it. Change existing passwords in the app.
4. Run `npm run dev` and check [GET /api/health](http://localhost:5000/api/health). Startup checks the deployment topology and initializes model indexes before listening.
5. In the frontend clone run `npm ci` then `npm run dev`. Sign in at [http://localhost:5173](http://localhost:5173) with your seeded account. Create a test employee. Use a separate browser profile for the employee walkthrough.

## Configuration

| Variable | Meaning |
|---|---|
| `MONGODB_URI` | Required private connection string with database name. The local test replica set can serve a separate development database at `mongodb://127.0.0.1:27017/attenddesk_dev?replicaSet=rs0&directConnection=true`. |
| `JWT_SECRET` | Required random secret, at least 32 characters. Generate privately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Changing it invalidates login cookies. |
| `JWT_EXPIRES_IN` | Positive whole number with suffix s, m, h or d. Use `12h` for development. Maximum 7 days. |
| `APP_ORIGIN` | Exact frontend origin with scheme and port, no path or trailing slash. Defaults to `http://localhost:5173` during development. Production requires an explicit HTTPS origin. |
| `APP_TIMEZONE` | Valid IANA time zone. Defaults to `Asia/Colombo`. Keep the frontend in sync. Existing work dates stay as recorded. |
| `PORT`, `NODE_ENV` | Default port 5000. Mode is development, test or production. Production enables Secure cookies. |
| `TRUST_PROXY_HOPS` | Default 0 for local connections. Set 0–10 only after checking the trusted forwarding path and direct access to the API. Verify the effect on IP-based limits. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed command only. Use a unique email and a password with 16 or more characters including letters and digits, no surrounding whitespace and at most 72 UTF-8 bytes. |
| `BREVO_API_KEY`, `EMAIL_FROM` | Optional pair. Use a verified sender. Leave both blank for local tests. The admin can manually share the one-time temporary password through a private channel. |

## Request contract

Requests use the `/api` prefix. JSON success responses have `success` and `data`. Failures include `message` and may include field-level `errors`. File downloads return CSV or PDF. The frontend already sets the required headers.

- Every write requires the configured browser Origin and `X-Requested-With: XMLHttpRequest`. The frontend should proxy the API on the same origin.
- Login issues an HttpOnly, SameSite=Lax session cookie. Restore with `GET /api/auth/me`. Protected calls other than that restore request require `X-AttendDesk-Session` set to the displayed user's `_id`, a dot and `tokenVersion`. This checks the tab's identity against the authenticated account. The API derives ownership and roles from the verified cookie and current user record.
- A 401 on a protected call clears the client's session view. A wrong current password returns 400. A role violation or blocked first-login action returns 403. Duplicate email, duplicate check-in and checkout without an open session return 409. Repeated failed login attempts are limited in memory.
- Setup is available via a generated temporary password or, when enabled, a single-use email link. Both expire in 24 hours. Email carries no password. Completing either path consumes both credentials. The password must contain at least eight characters, a letter and a digit and fit in 72 UTF-8 bytes. Sign out revokes all current sessions for the account. Changing an employee email revokes sessions and invalidates pending setup. Issue a reset if setup was incomplete.

| Access | Method and route after /api | Purpose |
|---|---|---|
| Public | GET /health | Health, time zone and timestamp |
| Public | POST /auth/login, POST /auth/setup-password | Login with email and password or set a password with token and newPassword |
| Signed in | GET /auth/me, POST /auth/change-password, POST /auth/logout | Restore, change with currentPassword and newPassword, or sign out everywhere |
| Admin | GET /dashboard/summary | Current roster and attendance totals |
| Admin | GET /employees, POST /employees, GET /employees/options | Search by name and status with pagination, create, or fetch selector fields |
| Admin | GET /employees/:id, PATCH /employees/:id | View and edit allowed profile fields |
| Admin | PATCH /employees/:id/deactivate, PATCH /employees/:id/activate, POST /employees/:id/reset-password | Manage access and recovery |
| Employee | POST /attendance/check-in, POST /attendance/check-out | Record own punch with server time |
| Employee | GET /attendance/today, GET /attendance/history | Current sessions and monthly history |
| Admin | GET /reports/summary, GET /reports/attendance, GET /reports/attendance/export | Team totals, individual report and download |

Use a `YYYY-MM` month. Individual reports require `employeeId` equal to the MongoDB user ID. Downloads also require `format=csv` or `format=pdf`. The human-readable employee code appears in the filename. Deactivated employees remain reportable.

## Data model and consistency

The route middleware authenticates, checks roles and validates inputs. Controllers handle HTTP and services implement the business rules. User holds the profile, access flags, credential hashes, version and optional hourly rate. Counter allocates employee codes. Attendance stores UTC times, local check-in date, active or closed state, duration in seconds and who closed the session.

A partial unique index allows one open session per employee. Check-in writes the active user and creates a session in one transaction. Deactivation updates that user and closes the open session together. Checkout matches an open record atomically. Multiple closed sessions on one day count as one worked day. Open sessions contribute no time. The full overnight duration belongs to the original check-in month. Gross pay uses completed seconds divided by 3600 times the current rate, rounded to two decimals. Estimates exclude overtime and deductions.

## Tests and hosting

- `npm run lint` runs Oxlint on source and tests. `npm test` runs validator, service and in-process Express regressions using synthetic fixtures. It needs no database or email credentials.
- `npm run test:mongo` separately uses a **disposable local replica set** named `rs0` on 127.0.0.1 port 27017. It ignores the configured URI, creates a random test database and drops only that database on cleanup. It checks real indexes, one-use setup, simultaneous punches, rollback and concurrent deactivation. Backend CI provisions this set on a fresh runner.
- To reproduce CI with Docker on an unused local port, run the first command below, wait for MongoDB to accept connections and run the second command once. Wait until the third command returns true before running the test. Stop the temporary container when finished. The container is disposable, so use it only for testing.

```sh
docker run --detach --rm --name attenddesk-mongo-test -p 127.0.0.1:27017:27017 mongo:8.0 --replSet rs0 --bind_ip_all
docker exec attenddesk-mongo-test mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
docker exec attenddesk-mongo-test mongosh --quiet --eval 'db.hello().isWritablePrimary'
npm run test:mongo
docker stop attenddesk-mongo-test
```

For Railway use this repository as the service root, install with `npm ci` and start with `npm start`. Set production variables privately. Confirm the frontend rewrite points at the intended API, including the /api prefix. Test cookies, headers and sign-out via the public frontend. Do not include real user records, setup links, secrets or login passwords in the repository or screenshots.

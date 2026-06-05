# AI Receptionist — Backend (Day 1)

Node.js + Express API for an AI phone receptionist. Twilio handles the voice
(speech ↔ text), Groq's Llama 3 is the brain, PostgreSQL stores everything.

> **Status — Day 1 + Day 2 complete (backend):**
> - Foundation, PostgreSQL + Sequelize migrations for all 5 tables, Express server
> - JWT auth (register / login / me / logout)
> - Twilio + Groq voice call loop end to end (incoming → gather → status)
> - Appointment booking from a live call with availability / no-double-booking
> - SMS notifications (appointment to caller + owner, new message to owner, call summary)
> - Full REST API: business profile, appointments, call-logs, messages, dashboard
> - Seed file for the "Michigan Demo Clinic"
>
> Next: Angular frontend (Days 3–5).

---

## 1. Prerequisites

- **Node.js 18+** (you have v22 ✅)
- **PostgreSQL 13+** running locally
- A **Twilio** account with a phone number (Michigan number for the demo)
- A **Groq** API key
- **ngrok** (or similar) to expose your local server to Twilio's webhooks

---

## 2. Install

```bash
cd backend
npm install
```

## 3. Configure environment

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Then edit `.env`:

- `DB_PASSWORD` — your local Postgres password
- `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` — from the Twilio console
- `GROQ_API_KEY` — from the Groq console
- `PUBLIC_BASE_URL` — your ngrok HTTPS URL (see step 6)
- `JWT_SECRET` — any long random string

## 4. Create the database & run migrations

Make sure PostgreSQL is running, then:

```bash
# create the database (uses DB_* from .env)
npm run db:create

# create all 5 tables
npm run db:migrate

# load the Michigan Demo Clinic (login: demo@clinic.com / demo123)
npm run db:seed
```

> One-shot reset (undo all → migrate → seed): `npm run db:reset`

To roll everything back: `npm run db:migrate:undo` (one step) or
`sequelize-cli db:migrate:undo:all`.

> Tables created: `businesses`, `business_profiles`, `appointments`,
> `call_logs`, `messages`.

## 5. Run the server

```bash
npm run dev      # nodemon, auto-reload
# or
npm start
```

You should see:

```
[db] PostgreSQL connection OK
[server] AI Receptionist API listening on http://localhost:3000
```

Quick check: open <http://localhost:3000/health>.

---

## 6. Connect Twilio (voice call test)

Twilio needs a public URL to reach your local server.

1. Start ngrok in a second terminal:
   ```bash
   ngrok http 3000
   ```
2. Copy the HTTPS forwarding URL (e.g. `https://abc123.ngrok-free.app`) into
   `.env` as `PUBLIC_BASE_URL`, then restart the server.
3. In the **Twilio console → Phone Numbers → your number → Voice
   Configuration**, set:
   - **A call comes in** → Webhook →
     `https://<your-ngrok>.ngrok-free.app/api/calls/incoming` (HTTP **POST**)
   - **Call status changes** →
     `https://<your-ngrok>.ngrok-free.app/api/calls/status` (HTTP **POST**)
4. Make sure a business row has `twilio_number` set to that exact Twilio
   number (E.164, e.g. `+13135551234`) so the call can be routed.
5. Call the number and talk to your AI receptionist 🎉

You can also test from the **Twilio dev phone / browser tool** in the console.

### Call flow

```
Caller → Twilio (speech→text) → /api/calls/incoming  (greet + listen)
                                → /api/calls/gather    (AI turn, repeat)
                                → /api/calls/status     (finalize duration)
```

---

## 7. Auth API (test with curl / Postman)

```bash
# Register
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"owner_name":"Jane","business_name":"Demo Clinic","email":"demo@clinic.com","password":"demo123","phone_number":"+13135550100"}'

# Login (returns { token, business })
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@clinic.com","password":"demo123"}'

# Me (use the token from login)
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <TOKEN>"
```

---

## Full REST API

All `/api/*` routes below (except the Twilio webhooks) require
`Authorization: Bearer <token>`.

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/register` | Create business + empty profile |
| POST | `/api/auth/login` | Returns `{ token, business }` |
| POST | `/api/auth/logout` | Stateless logout |
| GET | `/api/auth/me` | Current business + profile |
| GET | `/api/business/profile` | Business + profile |
| PUT | `/api/business/profile` | Update core info |
| PUT | `/api/business/hours` | Update `working_hours` |
| PUT | `/api/business/services` | Update `services[]` |
| PUT | `/api/business/faqs` | Update `faqs[]` |
| GET | `/api/appointments` | List (filter: `status,date,from,to`; paged) |
| GET | `/api/appointments/:id` | One appointment |
| PUT | `/api/appointments/:id` | Update / reschedule (re-checks slot) |
| DELETE | `/api/appointments/:id` | Delete |
| GET | `/api/call-logs` | List (filter: `intent,from,to`; paged) |
| GET | `/api/call-logs/:id` | One call + full transcript |
| GET | `/api/messages` | List (filter: `is_read`; paged) |
| PUT | `/api/messages/:id/read` | Mark read / unread |
| GET | `/api/dashboard/stats` | Today counts + 7-day call series |
| GET | `/api/dashboard/today` | Recent calls + upcoming appointments |
| POST | `/api/calls/incoming` | Twilio webhook (public) |
| POST | `/api/calls/gather` | Twilio webhook (public) |
| POST | `/api/calls/status` | Twilio webhook (public) |

## Project layout

```
src/
  index.js                 Express app + boot
  config/                  app config, sequelize config, db connection
  models/                  Sequelize models (Business, BusinessProfile, ...)
  migrations/              schema migrations (run in order)
  controllers/             authController, callController
  routes/                  auth, calls
  services/                aiService (Groq), twilioService
  middleware/              auth (JWT), rateLimit, errorHandler
  utils/                   helpers, constants
```

## Notes / next (Day 2)

- Appointment booking + no-double-booking availability check
- SMS notifications (caller + owner) via Twilio
- Seed file for the "Michigan Demo Clinic"
- Remaining REST endpoints: business profile, appointments, call-logs,
  messages, dashboard
- Twilio request signature validation on webhooks

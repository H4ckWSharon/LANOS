# LANOS AI — AI for Human Intelligence

> **Do not think for the student. Teach the student how to think.**

LANOS AI is a production-grade, independent-thinking and critical-reasoning learning platform built for students under 20 years of age — available in **all world languages** and cognitively calibrated to each student's **exact age (6–19), school class/grade, and curriculum board**.

## Architecture (Production v2.0)

- **Homepage (`/`)**: Editorial dark-luxury LANOS AI landing page (`Outfit` + `Instrument Serif`, interactive constellation canvas, live typing prompt, interactive Physics THINK demo, `DE | EN` toggle, and Postgres-backed `#warteliste` waitlist).
- **Learning Workspace PWA (`/app`)**: Pure OLED 5-screen Progressive Web App (`Think`, `History`, `Exam`, `Study`, `Profile`) with offline caching (`/sw.js`), install prompts, home-screen shortcuts, and automatic RTL layout support.
- **10-Agent Modular AI Engine (`gemini-3.1-flash-lite`)**:
  - **THINK**: 4-option hidden-answer thinking challenges, progressive Socratic coaching, misconception diagnostics, and anti-leak sanitization.
  - **EXAM**: 10, 15, or 20-question exams with hidden server-side answer keys, deterministic grading, cognitive root-cause analysis, and automatic Exam → Study knowledge gap linking.
  - **STUDY**: 10-step guided discovery pathways (never copy-paste essays), live `Simplify` / `Go Deeper` tutor adaptation, own-words self-assessment, and knowledge check.
- **Production Infrastructure (EU Frankfurt `fra1`)**:
  - **Neon Serverless PostgreSQL (`@neondatabase/serverless`)**: Persistent accounts, revocable multi-device sessions, single-use auth tokens, waitlist entries, learning sessions, knowledge gaps, retention schedules, and AI telemetry.
  - **Upstash Redis (`@upstash/redis` + `@upstash/ratelimit`)**: Distributed sliding-window rate limiting and short-lived session read caching.
  - **Minor Safety & GDPR**: Verifiable under-16 parental/guardian consent links (`/verify`), email verification, password reset & change, brute-force account lockout, Edge CSRF Origin verification (`src/middleware.ts`), GDPR JSON export (`/api/profile/export`), and account deletion.

## Setup

```bash
npm install
cp .env.example .env.local
# Populate GEMINI_API_KEY, DATABASE_URL, KV_REST_API_URL, KV_REST_API_TOKEN, LANOS_SESSION_SECRET
npm run db:migrate
npm run dev
```

- Homepage: `http://localhost:3000/`
- App Workspace: `http://localhost:3000/app`
- Security Verification Portal: `http://localhost:3000/verify`

# LANOS AI — AI for Human Intelligence

> **Do not think for the student. Teach the student how to think.**

LANOS AI is a production-grade, independent-thinking and critical-reasoning learning platform built for students under 20 years of age — available in **all world languages** and cognitively calibrated to each student's **exact age (6–19), school class/grade, and curriculum board**.

## Architecture (Production v3.0 · Supabase)

- **Homepage (`/`)**: Editorial dark-luxury LANOS AI landing page (`Outfit` + `Instrument Serif`, interactive constellation canvas, live typing prompt, interactive Physics THINK demo, `DE | EN` toggle, and Supabase-backed `#warteliste` waitlist).
- **Learning Workspace PWA (`/app`)**: Pure OLED 5-screen Progressive Web App (`Think`, `History`, `Exam`, `Study`, `Profile`) matching the LANOS Figma UI design, with offline support (`/sw.js`), voice thinking, install prompts, home-screen shortcuts, and automatic RTL layout support.
- **Temporary Chat Mode**: Private ephemeral Think challenges (`POST /api/think/temp`) whose hidden answer key stays AES-256-GCM encrypted server-side and is never written to database or History.
- **History Management & Delete**: Search, filter (`All`, `Think`, `Exams`, `Notes`), delete individual chats/exams/guides (`DELETE /api/history`, `DELETE /api/think/[id]`, `DELETE /api/exam/[id]`, `DELETE /api/study/[id]`), or clear history safely with inline confirmation.
- **10-Agent Modular AI Engine (`gemini-3.1-flash-lite`)**:
  - **THINK**: 4-option hidden-answer thinking challenges, progressive Socratic coaching, misconception diagnostics, and anti-leak sanitization.
  - **EXAM**: 10, 15, or 20-question exams with AES-256-GCM server-encrypted answer keys, deterministic grading, cognitive root-cause analysis, and automatic Exam → Study knowledge gap linking.
  - **STUDY**: 10-step guided discovery pathways (never copy-paste essays), live `Simplify` / `Go Deeper` tutor adaptation, own-words self-assessment, and encrypted knowledge check.
- **Production Infrastructure**:
  - **Supabase Auth + SSR (`@supabase/supabase-js` + `@supabase/ssr`)**: Google OAuth sign-up/sign-in, Email + Password sign-up with real email verification (`/auth/callback` PKCE & `/auth/confirm` OTP), password reset, and one-time post-Google calibration onboarding.
  - **Supabase PostgreSQL with Strict Row Level Security**: Every exposed `public` table enforces per-user `TO authenticated` + `(select auth.uid())` RLS, AES-256-GCM server-side answer vaults so browser queries can never inspect hidden answers, and zero Supabase Security Advisor warnings.
  - **Supabase Edge Functions**: `lanos-delete-account` (verified GDPR permanent deletion) and `lanos-parental-consent` (under-16 guardian approval).
  - **Upstash Redis**: Distributed sliding-window rate limiting across Vercel serverless instances.

## Setup

```bash
npm install
cp .env.example .env.local
# Populate GEMINI_API_KEY, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, LANOS_SESSION_SECRET, KV_REST_API_URL, KV_REST_API_TOKEN
npm run dev
```

- Homepage: `http://localhost:3000/`
- App Workspace: `http://localhost:3000/app`
- Security Verification Portal: `http://localhost:3000/verify`

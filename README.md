# LANOS — AI for Human Intelligence

**LANOS** is an AI-powered independent thinking, critical reasoning, examination, and guided-study Progressive Web App (PWA) built for students under 20.

> **Core Philosophy**: *Do not think for the student. Teach the student how to think.*

## Core Pages

1. **Think Page (`Home`)** — Converts any question, topic, or concept into a 4-option thinking challenge with a server-hidden answer key, Socratic reasoning evaluation, and 3 progressive hints (never behaves like a copy-paste chatbot).
2. **Exam Page** — Generates 10, 15, or 20-question MCQs with hidden answer keys, live countdown timer, question navigation grid, deterministic scoring, cognitive mistake analysis, knowledge-gap detection, and direct links to the Study Page.
3. **Study Page (`Notes`)** — Generates 10-section guided discovery study pathways (Introduction, Basic Concepts, Important Terms, Step-by-Step Explanation, Conceptual Understanding, Guiding Questions, Examples, Practice Activities, Own-Words Self-Assessment, and Knowledge Check) with an Adaptive Tutor (`Simplify` / `Go deeper`).
4. **History & Profile** — Unified searchable timeline, streak/test/retention metrics, editable academic preferences, under-13 parental consent protection, GDPR JSON data export/deletion, and PWA installation.

## Architecture

- **Frontend**: Next.js 15 (App Router, TypeScript), React 19, Tailwind CSS v4, installable PWA (`/manifest.webmanifest` + `/sw.js`).
- **AI Engine**: 10-agent modular intelligence layer + Central AI Orchestrator (`src/lib/ai/`) powered by `gemini-3.1-flash-lite` with strict Zod structured-output validation and answer-leak protection.
- **Database & Auth**: Node 24 native SQLite (`node:sqlite`), `scrypt` password hashing, HMAC-signed `HttpOnly` cookies, and per-student data isolation. *(MVP uses local/ephemeral SQLite; planned production upgrade: Postgres + Redis.)*

## Local Setup

```bash
cp .env.example .env.local
# Fill in GEMINI_API_KEY and LANOS_SESSION_SECRET in .env.local
npm install
npm run dev
```

Open `http://localhost:3000` and click **Continue as Demo Student** (or create a student account).

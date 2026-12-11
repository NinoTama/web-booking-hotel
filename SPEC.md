Act as a Senior Full-Stack Next.js Developer, UI/UX Designer, and Database Architect. Build a complete, production-ready **Hotel Booking Web Application** named "La Vie de Laufey" using **Next.js (App Router)** and a **MySQL/MariaDB** database configured to run locally on **Laragon** and **HeidiSQL**.

---

### 1. Tech Stack & Local Environment (Next.js + Laragon)
- **Framework:** Next.js 14/15 (App Router) with TypeScript, Tailwind CSS, and Lucide Icons.
- **Database Driver:** `mysql2/promise` using a singleton connection pool in `src/lib/db.ts` (to prevent connection exhaustion during Next.js hot-reloading).
- **Auth & Security:** `bcryptjs` for password hashing and `jose` for Edge-compatible JWT stored in HTTP-only cookies so route protection works cleanly in `src/middleware.ts`.
- **Next.js Config:** Configure `images.remotePatterns` in `next.config.ts` (or `next.config.mjs`) to allow `images.unsplash.com`.
- **Local `.env.local` (Laragon Default):**
  ```env
  DB_HOST=127.0.0.1
  DB_PORT=3306
  DB_USER=root
  DB_PASSWORD=
  DB_NAME=hotel_booking_db
  JWT_SECRET=stayease_super_secret_key_2026
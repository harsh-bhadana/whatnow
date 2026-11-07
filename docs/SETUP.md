# Setup Documentation

## Prerequisites
- Node.js (v22+ LTS)
- MongoDB instance (local or Atlas)

## Installation
1. Clone the repository.
2. Run `npm ci` to install dependencies.

## Environment Variables
Copy `.env.example` to `.env.local` and fill in the values:

### Required
- `MONGODB_URI`: Connection string for your MongoDB database.
- `TMDB_API_KEY`: Server-side API key from [TMDB](https://www.themoviedb.org/settings/api).
- `AUTH_SECRET`: Secret key for Auth.js / NextAuth.js v5 (generate with `npx auth secret`).
- `GOOGLE_CLIENT_ID`: Google OAuth client ID.
- `GOOGLE_CLIENT_SECRET`: Google OAuth client secret.

### Optional / Recommended
- `MONGODB_DB_NAME`: Database name (defaults to `whatNow`).
- `AUTH_URL`: Canonical app URL (e.g., `http://localhost:3000` locally).
- `GEMINI_API_KEY`: API key from [Google AI Studio](https://aistudio.google.com/) for AI scoring and benchmark rotation.
- `GEMINI_MODEL`: Gemini model override (defaults to `gemini-3.6-flash`).
- `CRON_SECRET`: Required bearer token for `GET /api/cron/rotate-benchmarks` (endpoint fails closed with `503` if unset).
- `SKIP_ENV_VALIDATION`: Set to `1` only during CI builds without runtime secrets.

## Running the App
Start the development server:
```bash
npm run dev
```

## Available Scripts
- `npm run dev`: Starts the Next.js development server.
- `npm run build`: Builds the application for production.
- `npm run start`: Starts the production server.
- `npm run lint`: Runs ESLint checks.
- `npm run typecheck`: Runs TypeScript type checking (`tsc --noEmit`).
- `npm test`: Runs Vitest unit tests.

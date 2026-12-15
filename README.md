# Hoidle

Daily Hearts of Iron IV guessing game (Classic and Borders modes) built with Next.js. The BFF lives in this app: Route Handlers under `src/app/api` talk to MongoDB and SeaweedFS (S3), and the daily answer never leaves the server.

## Local development

```bash
cp .env.example .env.local   # then set DAILY_SEED_SECRET (openssl rand -hex 32)
npm install
npm run db:up                # MongoDB on 127.0.0.1:27017, SeaweedFS S3 on 127.0.0.1:8334
npm run db:seed              # catalog from data/countries.csv + clue images from data/borders/
npm run dev
```

The seed is idempotent: re-running it updates names and attributes but never replaces an image an entity already has.

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Integration tests run only against real services:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017 S3_TEST_ENDPOINT=http://127.0.0.1:8334 npm test
```

They use a throwaway database (`hoi4dle-test-<pid>`, dropped afterwards) and a separate bucket (`hoi4dle-test-<pid>`).

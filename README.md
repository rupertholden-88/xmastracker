# Xmas Present Tracker

Mobile-first Christmas present tracker PWA built with Next.js App Router, Tailwind CSS, Lucide outline icons, Drizzle ORM, and Neon Postgres — designed to host **for free ($0/mo)** on Vercel.

## Features
- **Household PIN Gate & Shopper Switcher**: Zero email/password setup (`HOUSEHOLD_PIN` + 90-day `HttpOnly` signed cookie), with one-tap switcher to track who added or updated each item.
- **Link-Drop Gift Ideas**: Paste any product URL in the Quick-Add sheet and tap **Fetch info** to auto-populate the title, store, and price via a built-in server preview fetcher.
- **Opt-In Partner Voting**: Toggle **Ask partner to vote (Like / Pass)** on any `Idea` you want input on—already bought, arrived, or wrapped items stay completely free of voting clutter.
- **One-Tap Gift Pipeline**: Advance any item through `Idea → Bought → Arrived → Wrapped` with instant optimistic updates and Undo.
- **Per-Recipient & Total Budgets**: Track committed spend (`Bought` + `Arrived` + `Wrapped`) separately from planned `Idea` estimates.
- **Installable PWA**: Add to iPhone Safari or Android Chrome Home Screen, with automatic foreground refresh when switching back to the app.

## Local Development
```bash
npm install
npm run dev
```
Without `DATABASE_URL` set, local development automatically persists data to `.data/xmas-tracker.json` and uses default PIN `1225`.

## Free Hosting on Vercel ($0/month)
1. Push this repository to GitHub (or deploy directly via Vercel CLI).
2. Import the project in **Vercel** on the free **Hobby** plan.
3. In the Vercel project dashboard, go to **Storage → Browse Marketplace → Neon Postgres (Free)** and connect it (this automatically sets `DATABASE_URL`).
4. Add environment variables in **Project Settings → Environment Variables**:
   - `HOUSEHOLD_PIN` — your shared household PIN or passphrase
   - `AUTH_SECRET` — a random 32+ character string for signing session cookies
5. Deploy! Tables and initial starter data are created automatically on first visit (or run `npm run db:push` against `DATABASE_URL`).

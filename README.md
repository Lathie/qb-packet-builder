# Quiz Bowl Packet Builder

![The packet editor: question list on the left, a tossup with numbered clues in the middle, and the print preview on the right](docs/images/editor.png)

A self hosted web app for writing quiz bowl packets with friends. Whitelisted writers sign in, build packets of tossups, bonuses and notes, and export a PDF formatted like a standard packet.

- Clues carry a difficulty number: **0 is hardest**, and the export prints them in ascending order. Drag clues or renumber them to reorder.
- Type `(*)` where power ends. Everything before it prints bold.
- A question you're editing is locked for everyone else, who see a red buzzer light with your name. Locks free themselves after 10 minutes without typing, or within about 90 seconds if a tab closes or loses its connection.
- Changes save automatically and appear live for everyone.

Design: `docs/superpowers/specs/2026-12-10-qb-packet-builder-design.md`. Plan: `docs/superpowers/plans/2026-12-10-qb-packet-builder.md`.

## Stack

Next.js (App Router) on Vercel · Supabase (Postgres, Auth, Realtime) · TipTap · dnd-kit · `@react-pdf/renderer` (PDFs are made in the browser) · Vitest · Playwright · pgTAP.

## Local development

You need Node 20+ and a Docker engine. On this Mac that's Colima (`brew install colima docker`), not Docker Desktop.

```bash
colima start --cpu 4 --memory 6          # Docker engine
npx supabase start -x vector,logflare,imgproxy,edge-runtime,storage-api
npx supabase status                      # shows the local URL and keys
cp .env.example .env.local               # fill in from `supabase status`; set CRON_SECRET to anything
npm install
npm run users -- add-user you "Your Name"
npm run users -- make-admin you
npm run dev                              # http://localhost:3000
```

Database changes live in `supabase/migrations/`. Apply them with `npx supabase db reset` (this wipes local data).

### Tests

```bash
npm test          # unit tests: formatting rules, lint, locks, autosave, PDF smoke test
npm run test:db   # pgTAP tests of locks and row-level security (needs local Supabase running)
npm run e2e       # Playwright: two users and locks (needs local Supabase + `npx playwright install chromium`)
```

`test:db` pipes the SQL test files into the database container with `docker exec`, because Colima can't mount folders outside your home directory and `supabase test db` would find no tests.

## Managing accounts

There's no sign-up page. People sign in with a **username and password** that an admin gives them.

- **In the app:** admins open *Manage users* from the account menu to add users (it shows the password once, with a copy button), reset passwords, rename people, grant admin, or remove someone. An admin can't remove themselves or their own admin access.
- **From your computer:** `npm run users -- <command>` with `.env.local` pointing at the right Supabase project:
  - `add-user <username> "<Display Name>" [password]`
  - `reset-password <username> [password]`
  - `remove-user <username>`
  - `list-users`
  - `make-admin <username>`

Everyone can change their own password from the account menu.

## Deploying (not done yet)

Everything below is free-tier.

1. **Supabase:** create a project, then:
   - `npx supabase link --project-ref <ref>`, then `npx supabase db push --remote` to create the tables. **Include `--remote`:** this CLI targets the local stack by default, so a plain `db push` silently updates your local database instead.
   - Check with `npx supabase migration list --remote`: every migration should have a **remote** timestamp.
   - In Authentication → Sign In / Providers, turn **off** "Allow new users to sign up", and under Email turn **off** "Confirm email". The app never sends email.
2. **Vercel:** import the repository and set these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, from the Supabase API settings.
   - `SUPABASE_SERVICE_ROLE_KEY`. This is server only. Never prefix it with `NEXT_PUBLIC_`.
   - `CRON_SECRET`, a long random string. Vercel sends it to the cron route automatically.
3. **First admin:** put the production URL and secret key in a git-ignored `.env.prod.local` (`NEXT_PUBLIC_SUPABASE_URL=…` and `SUPABASE_SERVICE_ROLE_KEY=…`), then run `npx tsx --env-file=.env.prod.local scripts/users.ts add-user <you> "<Name>"` and `… make-admin <you>`. (`npm run users` always reads `.env.local`, which points at your local database.) After that, use the in-app admin panel.
4. **Keep-alive:** `vercel.json` schedules a daily call to `/api/keepalive`, so the free Supabase project never pauses for inactivity.

## Fonts

The PDF uses Tinos, a free font with the same metrics as Times New Roman, embedded from `public/fonts/` (SIL Open Font License; see `public/fonts/NOTICE.txt`).

# QB Packet Builder — Design

Date: 2026-12-10
Status: draft for approval

## Intent

A private web app where a small group of friends write quiz bowl packets
together and export them as PDFs that look like a standard packet (see
`All-Star Game.pdf` in this folder for the reference look). It replaces
passing a Word/Google doc around. It should stay simple: one group, one
level of hierarchy (packets), everyone is a peer.

## Goals

- Log in with credentials the owner creates and hands out; no public sign-up.
- Create packets; add tossups, bonuses and notes to them; reorder by dragging.
- Write tossups as a list of clue sentences, each with a difficulty number
  (0 = hardest; export sorts ascending).
- `(*)` anywhere in the text marks the end of power; everything before it
  prints bold.
- Answer line with optional accept / prompt / reject parts, plus attribution
  (written by / edited by).
- Lock a question while someone edits it; show locks live to everyone else.
- Export a PDF matching the reference look, with an optional lint pass.
- Run entirely on free tiers (Vercel Hobby + Supabase Free).

## Non-goals (v1)

- Version history / undo beyond the browser's own undo while typing.
- Sets, categories, distributions, editor review workflow, comments.
- Word/docx export, import of existing packets.
- Simultaneous co-editing of the *same* question (locks prevent it by design).
- Mobile editing (viewing on a phone is fine if it works, not a target).

## Anti-goals

- Losing someone's work, or one person silently overwriting another's.
- Anyone outside the group being able to sign up or read packets.
- Anything that costs money to run.

## Constraints

- **Vercel Hobby**: short-lived serverless functions, no long-lived sockets,
  one cron run per day. Non-commercial use only (this is).
- **Supabase Free**: Postgres + Auth + Realtime. Pauses a project after 7 days
  without activity → a daily Vercel cron pings it (see Keep-alive).
  Built-in auth email is rate-limited → we send no auth emails at all.
- PDF must handle non-ASCII text (ō, ğ, é, ’, “ ”) → embed a font; do not
  use the PDF standard-14 fonts.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Next.js on Vercel + Supabase (Postgres, Auth, Realtime) | Instant lock updates via Realtime; one extra service; free-tier pause handled by a daily ping. |
| B | Next.js + Vercel-hosted Postgres + Auth.js | Everything on Vercel, but no realtime → locks/updates by polling, more code, laggier. |
| C | Firebase | Good realtime, but less natural on Vercel and document storage fits ordered packet → question → clue data poorly. |

PDF: a headless-Chrome approach was rejected (too heavy for Vercel Hobby).
We use `@react-pdf/renderer`, run **in the browser**, so export never
touches Vercel function limits.

## Decided by the owner

- Approach A, on free tiers.
- Difficulty: 0 = hardest, higher = easier; export orders ascending.
- Layout A (three panes: list · editor · live preview), collapsing to layout
  C (list · editor, with a "Preview PDF" button) on narrow screens.
- Credentials are created locally by the owner and sent out; no Google login,
  no email links.
- Bonuses included in v1 (structure below is my proposal, accepted in
  principle).
- A user-management admin panel for admins (in addition to the local script).
- Drag and drop to reorder both clue sentences and packet items.

## Calls I made (owner can override)

Marked **[call]** below. Summary: notes between questions; moderator notes;
`<Author, ed. Editor>`; `[10e]/[10m]/[10h]` with a toggle; 10-minute idle lock
expiry; no lock take-over; autosave; no version history; HTML live preview +
browser-generated PDF sharing one layout function; account management by a
local script.

---

## Data model

### Packet
- `id`, `name` (shown in the packet list; also the PDF file name)
- `header`: lines of text, printed bold at the top
  (e.g. `2026 PACE NSC` / `All-Star Game`)
- `show_bonus_difficulty`: bool, default true (prints `[10e]` vs `[10]`)
- `created_at`, `updated_at`

### Packet item
One table for everything that goes in a packet.
- `id`, `packet_id`, `kind`: `tossup` | `bonus` | `note`
- `section`: `tossups` | `bonuses`
- `position`: order within its section (fractional or re-numbered; builder's call)
- `content`: JSON, shape depends on `kind` (below)
- `updated_at`, `updated_by`

### Tossup content
- `moderator_note` (rich text, optional) — printed italic right after the
  number, not bold. e.g. *Two answers required.* **[call]**
- `clues`: list of `{ id, difficulty: number ≥ 0, text: rich text }`.
  Decimals allowed so you can slot a clue between 2 and 3 with 2.5.
  Ties keep entry order.
- `answer`, `accept`, `prompt`, `reject`, `answer_notes` (rich text;
  all optional except `answer`)
- `author`, `editor` (plain text, free-form so "A and B" works; `author`
  defaults to the creator's display name)

### Bonus content
- `moderator_note`, `leadin` (rich text)
- `parts`: list (default 3, can add/remove) of
  `{ id, value: 10, difficulty: 'e'|'m'|'h', text, answer, accept, prompt, reject, answer_notes }`
  — parts keep the order they're listed in; no sorting.
- `author`, `editor`

### Note content **[call]**
- `text` (rich text). For section notes like "Note to players: These next
  questions are mashups…". Prints preceded by a horizontal rule, unnumbered.

### Users
- Supabase Auth users (email + password). The email is synthetic
  (`<username>@qb.invalid`); people log in with **username + password**.
- `profiles`: `id`, `username`, `display_name`, `is_admin` (bool).

### Locks
- `locks`: `lock_key` (pk; `item:<id>` or `packet:<id>`), `user_id`,
  `acquired_at`, `heartbeat_at`.

## Rich text

Stored as TipTap/ProseMirror JSON restricted to inline text with these
marks only: **italic**, **bold**, **underline**, **gray** (pronunciation
guides / asides). Toolbar buttons: I, B, U, Gray, plus a "Required" button
that applies bold+underline together. No paragraphs, lists, links or
colors beyond gray. `(*)` is ordinary text typed (or inserted by a toolbar
button) wherever power ends.

## Packet rendering rules

All of these live in **one pure function** that turns a packet into a
layout model (paragraphs of styled text runs). Both the live preview (HTML)
and the PDF (`@react-pdf/renderer`) render that model, so they can't drift.
This function and the lint are unit-tested.

### Page
- US Letter, ~1in margins, serif 12pt, embedded Times-metric font with
  bold/italic/bold-italic (e.g. Tinos or Liberation Serif) **[call]**.
- Header lines bold at top.
- A question is never split across pages; a blank line between questions.
- If the packet has bonuses, they start on a new page under a bold
  "Bonuses" heading, and the tossups get a "Tossups" heading **[call]**.
  With no bonuses, no headings (matches the reference).

### Tossup
1. Number (`N.`) in bold; tossups numbered 1..n, notes don't take numbers.
2. Moderator note, italic, not bold.
3. Clues sorted by difficulty ascending (ties: entry order), joined with a
   single space.
4. Everything up to and including the **first** `(*)` is bold (existing
   italics stay, as bold-italic). Everything after is regular.
   No `(*)` → nothing bold (lint warns).
5. Next line: `ANSWER: ` + answer, then if any of accept/prompt/reject are
   filled, a bracket: `[accept …; prompt on …; reject …]` (only the filled
   ones, in that order, joined by `; `), then `(answer_notes)` if filled.
6. Next line: `<Author, ed. Editor>`; `<Author>` if no editor.

### Bonus
```
N. [moderator note] Lead-in text. For 10 points each:
[10e] Part text.
ANSWER: … [accept …; prompt on …; reject …]
[10m] …
[10h] …
<Author, ed. Editor>
```
- Bonuses numbered 1..m separately. `[10e]` becomes `[10]` when the packet's
  `show_bonus_difficulty` is off. No bold in bonuses.

### Note
- Horizontal rule, blank line, the note text, blank line.

## Lint (export dialog)

Export opens a dialog with a checkbox **"Check for 'For 10 points'"**
(default on). When checked:
- Each tossup's final clue (after sorting) must contain "For 10 points"
  (case-insensitive).
- Each bonus lead-in must contain "For 10 points each".
- Always (regardless of checkbox), warn on: tossup with no `(*)`, more than
  one `(*)`, empty answer, empty clue. **[call]**

Problems list with links that jump to the question. Buttons: "Export
anyway" / "Cancel". No problems → downloads straight away.

## Collaboration

### Accounts **[call]**
- Public sign-up disabled in Supabase.
- A local script (run by the owner with the service-role key in a local
  `.env`, never deployed to the client):
  - `add-user <username> "<Display Name>" [password]` → prints the
    credentials to send out (generates a password if none given)
  - `reset-password <username> [password]`
  - `remove-user <username>`
  - `list-users`
- In the app, a user can change their own password from an account menu.
- Everyone signed in has equal rights over all packets; `is_admin` only
  grants access to the admin panel.
- The local script also has `make-admin <username>`, used once to make the
  owner the first admin; after that the admin panel covers everything.

### Admin panel
- Page `/admin`, visible in the account menu only to admins; the server
  checks `is_admin` on every admin action (not just hiding the link).
- List users: username, display name, admin flag, last sign-in.
- **Add user**: username + display name; password generated (or typed),
  shown once with a "Copy credentials" button to paste into a message.
- **Reset password**: same generate-and-show-once flow.
- **Edit display name**, **toggle admin**, **remove user** (confirm).
  An admin can't remove themselves or remove their own admin flag, so the
  group can't end up with no admin **[call]**.
- Admin actions run in Next.js server routes using the Supabase
  service-role key, which is a server-only Vercel environment variable and
  never reaches the browser.

### Locks
- Clicking a question only *selects* it (read-only view + preview), so
  browsing doesn't lock anything. The lock is acquired the moment you click
  into one of its fields (or the packet header / a drag handle) **[call]**,
  through a database function that succeeds only if the lock is free or
  stale. You can't edit without the lock.
- While held, the client sends a heartbeat every ~20s. A lock is **stale**
  after 60s without a heartbeat (crashed tab, lost Wi-Fi).
- Released on: clicking another question, "Done", closing the tab
  (best-effort), or **10 minutes without typing** **[call]**.
- No take-over: others wait for release or staleness **[call]**.
- Locked items show a red badge with the holder's name in the list and
  preview; others can read but not edit.
- Database row-level security enforces it: an item (or packet header/order)
  can only be updated by the user who holds its non-stale lock. A client bug
  can't overwrite someone else's work.
- Separate `packet:<id>` lock covers header, packet settings and reordering.
  Adding an item needs no lock (it's appended to the end of its section), so
  one person reordering doesn't block others from adding questions.
  Deleting an item needs its own lock (i.e. nobody else is editing it).
  Deleting a packet is refused while anyone else holds a lock in it.

### Live updates and saving
- Supabase Realtime subscriptions on `packet_items`, `packets`, `locks` for
  the open packet: others' edits and lock changes appear within a second or so.
- Autosave: debounced ~1.5s after typing stops, plus on release. A small
  "Saved" / "Saving…" / "Not saved — retrying" indicator. No Save button.

### Keep-alive
- `/api/keepalive` runs a trivial query; Vercel cron calls it daily so the
  Supabase free project never hits 7 days idle.

## Drag and drop

- **Packet items**: drag handles in the left list. Tossups and bonuses
  reorder within their own section; notes can be dragged into either
  section. Needs the `packet:<id>` lock, taken automatically when a drag
  starts (if someone else holds it, the handles are disabled with a tooltip
  naming them). Numbers update immediately.
- **Clues**: drag handles on clue rows (needs the item lock, which you
  already have while editing). Because order *is* difficulty, a drop
  **renumbers every clue 0, 1, 2, … in the new order** **[call]** — typing
  numbers and dragging stay consistent, and there are never ties or
  decimals left over from a drag.
- Keyboard-accessible dragging (dnd-kit gives this).

## Screens

- **Login**: username + password.
- **Packets**: list (name, item counts, last edited by/when), "New packet",
  rename, delete (confirm).
- **Packet editor** (layout A):
  - Left: header, then the ordered list of tossups / notes / bonuses
    (number + answer as the label), lock badges, drag handles,
    "+ Tossup / + Bonus / + Note", "Export PDF".
  - Middle: the selected item's editor. Tossup: moderator note, clue rows
    (drag handle + difficulty box + text; list re-sorts when a difficulty
    box loses focus), "+ clue", answer / accept / prompt / reject / notes,
    author / editor. Bonus parts can be dragged to reorder too.
  - Right: live preview of the selected item, rendered from the layout model.
  - Narrow screens: right pane hidden, "Preview PDF" button instead (layout C).
- **Account menu**: display name, change password, admin panel (admins
  only), log out.
- **Admin**: see Admin panel.

## Stack

Next.js (App Router, TypeScript), Supabase JS, TipTap, `@react-pdf/renderer`,
a drag-and-drop library (e.g. dnd-kit), Vitest for the rendering/lint
functions. Visual design via the frontend-design skill.

## Left to the builder

- Visual style, components, CSS approach.
- Exact lock/heartbeat/debounce timings (within the behavior above).
- Position scheme for ordering, schema migrations layout, font choice
  (must be Times-like with the four styles and good Unicode coverage).
- How rich-text JSON maps to layout runs.

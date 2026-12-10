# QB Packet Builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private, whitelist-only web app where friends co-write quiz bowl packets (tossups, bonuses, notes) with per-question locks, and export them as PDFs matching `All-Star Game.pdf`.

**Architecture:** Next.js (App Router, TypeScript) on Vercel Hobby; Supabase Free for Postgres, username/password auth and Realtime. All packet formatting rules live in one pure `layoutPacket()` function rendered two ways: HTML (live preview) and `@react-pdf/renderer` (PDF, generated in the browser). Locks and write permissions are enforced in Postgres (security-definer functions + RLS), the UI only reflects them.

**Tech Stack:** Next.js (latest), React, TypeScript, `@supabase/supabase-js` + `@supabase/ssr`, TipTap (`@tiptap/react`, `@tiptap/starter-kit` pieces), `@dnd-kit/core` + `@dnd-kit/sortable`, `@react-pdf/renderer`, Vitest, Playwright, Supabase CLI via `npx supabase` (pgTAP tests), `tsx` for scripts. Package manager: npm.

**Spec:** `docs/superpowers/specs/2026-12-10-qb-packet-builder-design.md` (read it; this plan argues from it). Reference PDF: `All-Star Game.pdf`.

## Global Constraints

- **Do not deploy** (no Vercel project, no hosted Supabase project, no `supabase link`/`db push`). Everything runs and is tested locally; Task 18 only writes the deploy docs and config.

- Free tiers only: Vercel Hobby + Supabase Free. No headless Chrome; PDF is generated in the browser.
- No auth emails are ever sent. Public sign-up disabled (`enable_signup = false` locally; dashboard toggle in production).
- Login is username + password; the auth email is synthetic: `<username>@qb.invalid` (if GoTrue rejects it in Task 8, use `<username>@users.qb-packets.local` and change only `usernameToEmail`).
- `SUPABASE_SERVICE_ROLE_KEY` is server-only: used in `scripts/` and in server actions/routes; never imported from a `"use client"` file.
- Difficulty: `0` = hardest, export sorts ascending; ties keep entry order; decimals allowed (≥ 0).
- `(*)`: everything up to and including the **first** `(*)` prints bold.
- Answer bracket: `[accept …; prompt on …; reject …]`, only filled parts, in that order, joined by `; `; then ` (notes)` if filled.
- Attribution: `<Author, ed. Editor>`; `<Author>` when editor is blank.
- Bonus part label `[10e]`/`[10m]`/`[10h]`; `[10]` when `showBonusDifficulty` is false.
- Lock stale after **60 s** without heartbeat; heartbeat every **20 s**; client releases after **10 min** without typing; no take-over.
- Autosave debounce **1500 ms**.
- PDF: US Letter, 72 pt margins, Tinos 12 pt (Regular/Bold/Italic/BoldItalic TTFs in `public/fonts/`), questions never split across pages.
- Rich text marks allowed: `italic`, `bold`, `underline`, `gray` only.

## Review Focus

1. **`(*)` inside or across formatted text** (e.g. `(*)` typed right after an italic title, or the `(*` part italic): bold must still stop exactly after the first `(*)` and keep italics → test in Task 4 (`applyPower splits across runs`).
2. **Blank optional fields** (no editor, no accept/prompt/reject, no moderator note, zero clues, bonus with zero parts): no `[]`, `<, ed. >`, stray spaces or empty paragraphs → tests in Tasks 4 and 5.
3. **Non-ASCII text** (ō, ğ, é, curly quotes, em dash) must appear correctly in the PDF → Tinos embedded; fixture check in Task 17.
4. **Lock lost while typing** (laptop slept > 60 s and someone else took it): the save fails, the editor shows "Not saved — lock lost", goes read-only, and keeps the unsaved text on screen to copy → test in Task 12 (`useLock reports lost`) and Playwright in Task 19.
5. **Two people click into the same free question at once:** exactly one gets the lock; the other sees the badge → pgTAP test in Task 7 (`second acquire returns first holder`) and Playwright in Task 19.

---

## File structure

```
qb-packet-builder/
  package.json, tsconfig.json, next.config.ts, vitest.config.ts, playwright.config.ts
  .env.example, .gitignore (.env*.local, .superpowers/, node_modules, .next)
  vercel.json                         # daily cron → /api/keepalive
  README.md                           # setup + deploy steps
  public/fonts/Tinos-{Regular,Bold,Italic,BoldItalic}.ttf
  supabase/config.toml                # from `supabase init`, enable_signup=false
  supabase/migrations/0001_init.sql   # tables, RLS, lock + reorder functions, realtime
  supabase/tests/locks.test.sql       # pgTAP
  scripts/users.ts                    # CLI: add-user, reset-password, remove-user, list-users, make-admin
  src/lib/model/types.ts              # content + item + packet types
  src/lib/model/factories.ts          # emptyTossup(), emptyBonus(), emptyNote(), newClue()
  src/lib/render/richtext.ts          # RichText ↔ runs helpers
  src/lib/render/clues.ts             # sortClues, renumberInOrder
  src/lib/render/layout.ts            # layoutTossup/Bonus/Note/Packet, applyPower, answerLine
  src/lib/render/lint.ts              # lintPacket
  src/lib/render/__tests__/*.test.ts
  src/lib/supabase/{browser.ts,server.ts,admin.ts}
  src/lib/users/manage.ts             # shared by CLI + admin panel
  src/lib/users/__tests__/manage.test.ts
  src/lib/data/mappers.ts             # DB row ↔ model
  src/lib/data/usePacket.ts           # load + realtime subscription
  src/lib/locks/lockState.ts          # pure helpers
  src/lib/locks/useLock.ts            # acquire/heartbeat/idle/release hook
  src/lib/locks/__tests__/*.test.ts
  src/lib/pdf/PacketPdf.tsx           # react-pdf document from PacketLayout
  src/lib/pdf/exportPdf.ts            # build blob + download
  src/components/RichTextField.tsx    # TipTap single-line-ish field + toolbar
  src/components/preview/LayoutHtml.tsx
  src/components/editor/{ItemList,TossupEditor,BonusEditor,NoteEditor,HeaderEditor,ClueList,AnswerFields,LockBadge,SaveStatus,ExportDialog}.tsx
  src/app/login/page.tsx
  src/app/(app)/layout.tsx            # requires session; account menu
  src/app/(app)/page.tsx              # packet list
  src/app/(app)/packets/[id]/page.tsx # editor (layout A / C)
  src/app/(app)/admin/{page.tsx,actions.ts}
  src/app/(app)/account/actions.ts    # change password
  src/app/api/keepalive/route.ts
  src/middleware.ts (or src/proxy.ts if the installed Next version uses that name)
  e2e/locks.spec.ts
```

---

### Task 1: Scaffold the project

**Files:** Create everything from `create-next-app`, plus `vitest.config.ts`, `.env.example`, `.gitignore` additions, `src/lib/sanity.test.ts`.

- [ ] **Step 1:** `cd /Volumes/DataRod/projects/qb-packet-builder && git init` then `npx create-next-app@latest . --ts --eslint --app --src-dir --tailwind --import-alias "@/*" --use-npm` (the folder already holds the PDF, `docs/`, `.superpowers/`; if create-next-app refuses a non-empty folder, scaffold into `/private/tmp/claude-501/s/840113808516/scratchpad/scaffold` and move the files in).
- [ ] **Step 2:** `npm i @supabase/supabase-js @supabase/ssr @tiptap/react @tiptap/pm @tiptap/core @tiptap/extension-document @tiptap/extension-paragraph @tiptap/extension-text @tiptap/extension-italic @tiptap/extension-bold @tiptap/extension-underline @tiptap/extension-history @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities @react-pdf/renderer` and `npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react tsx @playwright/test supabase`.
- [ ] **Step 3:** `vitest.config.ts` with `environment: 'jsdom'`, alias `@` → `src`. Add scripts: `"test": "vitest run"`, `"test:db": "supabase test db"`, `"e2e": "playwright test"`, `"users": "tsx --env-file=.env.local scripts/users.ts"`.
- [ ] **Step 4:** `.env.example` with `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=` (anon/publishable key), `SUPABASE_SERVICE_ROLE_KEY=`, `CRON_SECRET=`. Append `.superpowers/` and `.env*.local` to `.gitignore`.
- [ ] **Step 5:** Write `src/lib/sanity.test.ts` (`expect(1 + 1).toBe(2)`), run `npm test` → PASS. `npm run build` → succeeds.
- [ ] **Step 6:** Commit (include the spec, plan and reference PDF): `git add -A && git commit -m "chore: scaffold Next.js app with test tooling"`.

---

### Task 2: Model types and rich-text helpers

**Files:** Create `src/lib/model/types.ts`, `src/lib/model/factories.ts`, `src/lib/render/richtext.ts`, `src/lib/render/__tests__/richtext.test.ts`.

**Interfaces — Produces:**
```ts
// types.ts
export type Mark = 'italic' | 'bold' | 'underline' | 'gray';
export type TextNode = { type: 'text'; text: string; marks?: { type: Mark }[] };
export type RichText = { type: 'doc'; content?: { type: 'paragraph'; content?: TextNode[] }[] };
export type Clue = { id: string; difficulty: number; text: RichText };
export type AnswerFields = { answer: RichText; accept: RichText; prompt: RichText; reject: RichText; answerNotes: RichText };
export type TossupContent = AnswerFields & { moderatorNote: RichText; clues: Clue[]; author: string; editor: string };
export type BonusPart = AnswerFields & { id: string; value: number; difficulty: 'e' | 'm' | 'h'; text: RichText };
export type BonusContent = { moderatorNote: RichText; leadin: RichText; parts: BonusPart[]; author: string; editor: string };
export type NoteContent = { text: RichText };
export type Section = 'tossups' | 'bonuses';
type ItemBase = { id: string; packetId: string; section: Section; position: number; updatedAt: string; updatedBy: string | null };
export type PacketItem = ItemBase & (
  | { kind: 'tossup'; content: TossupContent }
  | { kind: 'bonus'; content: BonusContent }
  | { kind: 'note'; content: NoteContent });
export type Packet = { id: string; name: string; header: string[]; showBonusDifficulty: boolean; createdAt: string; updatedAt: string };
export type Run = { text: string; italic?: boolean; bold?: boolean; underline?: boolean; gray?: boolean };
export type Paragraph = Run[];
// richtext.ts
export function emptyDoc(): RichText;
export function fromPlain(text: string): RichText;            // one paragraph, no marks ('' → emptyDoc())
export function toRuns(rt: RichText): Run[];                  // paragraphs joined by ' '; marks → flags; drops empty-text nodes
export function plainText(rt: RichText): string;              // concatenated text of toRuns
export function isEmpty(rt: RichText): boolean;               // plainText(rt).trim() === ''
// factories.ts
export function newClue(difficulty: number): Clue;            // id = crypto.randomUUID()
export function emptyTossup(author: string): TossupContent;   // one clue at difficulty 0
export function emptyBonus(author: string): BonusContent;     // 3 parts, value 10, difficulties ['e','m','h'] in that order
export function emptyNote(): NoteContent;
```

- [ ] **Step 1: Failing tests** in `richtext.test.ts`:
  - `toRuns maps marks`: a doc with nodes `"Haydn's "` (no marks), `"The Creation"` (italic, bold) → `[{text:"Haydn's "}, {text:"The Creation", italic:true, bold:true}]`.
  - `toRuns joins paragraphs with a space`: two paragraphs `"a"`, `"b"` → plainText `"a b"`.
  - `isEmpty`: `emptyDoc()` → true; `fromPlain("  ")` → true; `fromPlain("x")` → false.
  - `emptyBonus has e/m/h parts worth 10`: `emptyBonus('Al').parts.map(p => [p.value, p.difficulty])` equals `[[10,'e'],[10,'m'],[10,'h']]`.
- [ ] **Step 2:** `npx vitest run src/lib/render/__tests__/richtext.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement the files above.
- [ ] **Step 4:** Run again → PASS.
- [ ] **Step 5:** `git commit -m "feat: content model and rich-text helpers"`.

---

### Task 3: Clue ordering

**Files:** Create `src/lib/render/clues.ts`, `src/lib/render/__tests__/clues.test.ts`.

**Interfaces — Produces:**
```ts
export function sortClues(clues: Clue[]): Clue[];                          // ascending difficulty, stable (ties keep array order), returns new array
export function renumberInOrder(clues: Clue[], orderedIds: string[]): Clue[]; // returns clues in orderedIds order with difficulty = index (0,1,2…)
```

- [ ] **Step 1: Failing tests:**
  - `sorts ascending, 0 first`: difficulties `[3, 0, 1.5]` → `[0, 1.5, 3]`.
  - `ties keep entry order`: ids `a(2), b(1), c(2)` → `b, a, c`.
  - `does not mutate input`.
  - `renumberInOrder renumbers from zero`: clues `a(0) b(4) c(9)`, order `[c, a, b]` → `[{c,0},{a,1},{b,2}]`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** `git commit -m "feat: clue sorting and drag renumbering"`.

---

### Task 4: Tossup layout (power, answer line, attribution)

**Files:** Create `src/lib/render/layout.ts`, `src/lib/render/__tests__/layout-tossup.test.ts`.

**Interfaces — Produces:**
```ts
export function applyPower(runs: Run[]): Run[];   // bold through the end of the first "(*)"; no "(*)" → unchanged
export function answerLine(f: AnswerFields, label?: string): Paragraph; // label default 'ANSWER: '
export function attribution(author: string, editor: string): Paragraph;  // [] when both blank
export function layoutTossup(t: TossupContent, n: number): Paragraph[];
```
Paragraph 1 = `[{text:`${n}. `, bold:true}]` + (moderator note runs, italic, not bold, + `' '` if non-empty) + `applyPower(clue runs of sortClues(t.clues), joined by single ' ' runs, empty clues skipped)`. Paragraph 2 = `answerLine(t)`. Paragraph 3 = `attribution(...)` if non-empty. Adjacent runs with identical flags may be merged (tests compare via a `normalize()` helper that merges them, defined in the test file).

`applyPower` algorithm (the `(*)` may span runs):
```
text = runs.map(r => r.text).join('')
i = text.indexOf('(*)'); if i < 0 return runs
cut = i + 3
walk runs with running offset; a run entirely before cut → bold:true;
a run straddling cut → split into [before cut → bold:true, after → unchanged]; after → unchanged
```

`answerLine`: `ANSWER: ` + answer runs; bracket parts built from non-empty `accept` → `accept ` + runs, `prompt` → `prompt on ` + runs, `reject` → `reject ` + runs, joined by `; `, wrapped in ` [` … `]`; then ` (` + answerNotes runs + `)` if non-empty.

- [ ] **Step 1: Failing tests** (`plain(paragraph)` = joined text; `boldText(paragraph)` = joined text of bold runs):
  - `orders clues by difficulty`: clues `B(1) "Second."`, `A(0) "First."`, `C(2) "For 10 points, name this."` → `plain(p[0]) === "1. First. Second. For 10 points, name this."`.
  - `bolds through first (*)`: clues `"Hard clue (*) easy part."` (0), `"For 10 points, x."` (1) → `boldText(p[0]) === "1. Hard clue (*)"`.
  - `applyPower splits across runs`: runs `[{text:'visit to (', }, {text:'*) William', italic:true}]` → `[{text:'visit to (',bold:true},{text:'*)',italic:true,bold:true},{text:' William',italic:true}]`.
  - `keeps italics inside power as bold-italic`: clue with italic run `The Creation` before `(*)` → that run has `italic:true, bold:true`.
  - `only the first (*) counts`: `"a (*) b (*) c"` → `boldText === "1. a (*)"` (after number).
  - `moderator note italic and not bold`: note `Two answers required.` → run `{text:'Two answers required.', italic:true}` without bold, then `' '`, then clue text.
  - `answer line with all parts`: answer `Slough`, accept `Slow`, prompt `town`, reject `London`, notes `rhymes with “cow”` → `"ANSWER: Slough [accept Slow; prompt on town; reject London] (rhymes with “cow”)"`.
  - `answer line with only prompt`: → `"ANSWER: the Kim family [prompt on Koreans]"`.
  - `answer line with nothing extra has no brackets`: → `"ANSWER: Troy"`.
  - `attribution`: `('Forrest Weintraub','')` → `"<Forrest Weintraub>"`; `('A','B')` → `"<A, ed. B>"`; `('','')` → `[]`.
  - `blank tossup has no stray spaces`: `layoutTossup(emptyTossup(''), 1)` → `plain(p[0]).trimEnd() === "1."`, `plain(p[1]) === "ANSWER: "`… i.e. `plain(p[1]).trimEnd() === "ANSWER:"`, and exactly 2 paragraphs (no attribution).
- [ ] **Step 2:** `npx vitest run src/lib/render/__tests__/layout-tossup.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** `git commit -m "feat: tossup layout with power and answer line"`.

---

### Task 5: Bonus, note and packet layout

**Files:** Modify `src/lib/render/layout.ts`; create `src/lib/render/__tests__/layout-packet.test.ts`.

**Interfaces — Produces:**
```ts
export type Block =
  | { type: 'header'; lines: string[] }
  | { type: 'heading'; text: 'Tossups' | 'Bonuses' }
  | { type: 'item'; itemId: string; kind: PacketItem['kind']; paragraphs: Paragraph[] }
  | { type: 'pageBreak' };
export type PacketLayout = Block[];
export function layoutBonus(b: BonusContent, n: number, showDifficulty: boolean): Paragraph[];
export function layoutNote(n: NoteContent): Paragraph[];       // the note text as one paragraph ([] if empty)
export function itemNumbers(items: PacketItem[]): Map<string, number>; // tossups 1..n, bonuses 1..m, notes absent; by section then position
export function layoutItem(item: PacketItem, items: PacketItem[], showDifficulty: boolean): Paragraph[]; // used by preview pane
export function layoutPacket(packet: Packet, items: PacketItem[]): PacketLayout;
```
Bonus: P1 = `n. ` (bold) + moderator note (italic) + leadin runs (no bold anywhere in bonuses). Then per part in array order: `[10e] ` + part text runs; then `answerLine(part)`. Last: attribution. Label `[${value}${showDifficulty ? difficulty : ''}] `.
Note items render as `{type:'item', kind:'note'}`; the renderers draw the horizontal rule for `kind === 'note'`.
`layoutPacket`: `header` block (non-blank lines) → if any bonus items exist: `heading Tossups` → tossup-section items → `pageBreak` → `heading Bonuses` → bonus-section items; else tossup-section items only (note items in bonuses section still render after a pageBreak + Bonuses heading only if that section is non-empty).

- [ ] **Step 1: Failing tests:**
  - `bonus format`: leadin `"Name these things. For 10 points each:"`, parts `[e "Part one." / ans A]`, `[m …/B]`, `[h …/C]`, author `Al` → paragraphs' plain text equal `["1. Name these things. For 10 points each:", "[10e] Part one.", "ANSWER: A", "[10m] …", "ANSWER: B", "[10h] …", "ANSWER: C", "<Al>"]`.
  - `bonus difficulty toggle off`: label `"[10] "`.
  - `bonus with zero parts`: paragraphs are leadin + attribution only.
  - `numbering skips notes and is per section`: items `T, note, T` (tossups) and `B, B` (bonuses) → numbers T→1, T→2, B→1, B→2; note absent.
  - `packet without bonuses has no headings`: block types `['header','item','item']`.
  - `packet with bonuses`: block types `['header','heading','item','pageBreak','heading','item']` with heading texts `Tossups`, `Bonuses`.
  - `blank header lines dropped`: header `['2026 PACE NSC', '', 'All-Star Game']` → lines `['2026 PACE NSC','All-Star Game']`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** `git commit -m "feat: bonus, note and packet layout"`.

---

### Task 6: Lint

**Files:** Create `src/lib/render/lint.ts`, `src/lib/render/__tests__/lint.test.ts`.

**Interfaces — Produces:**
```ts
export type LintCode = 'missing-for-10' | 'missing-for-10-each' | 'no-power' | 'multiple-power' | 'empty-answer' | 'empty-clue';
export type LintIssue = { itemId: string; label: string; code: LintCode; message: string }; // label e.g. "Tossup 3", "Bonus 2"
export function lintPacket(items: PacketItem[], opts: { checkForTenPoints: boolean }): LintIssue[];
```
Rules: `missing-for-10` — last clue of `sortClues` lacks `/for 10 points/i` (only when `checkForTenPoints`). `missing-for-10-each` — bonus leadin lacks `/for 10 points each/i` (only when checked). Always: `no-power` (0 occurrences of `(*)` across all clues), `multiple-power` (>1), `empty-answer` (tossup answer or any bonus part answer empty), `empty-clue` (any clue empty). Messages are short English sentences, e.g. `"Last clue doesn't contain “For 10 points”."`. Order: by section, position.

- [ ] **Step 1: Failing tests:** good tossup → `[]`; last clue (after sort) lacking phrase → one `missing-for-10` with label `"Tossup 1"`; same with `checkForTenPoints:false` → `[]`; phrase present only in a *non-last* clue → still flagged; `for 10 POINTS` lowercase/uppercase → passes; no `(*)` → `no-power` regardless of checkbox; two `(*)` in different clues → `multiple-power`; bonus leadin `"…For 10 points each:"` → ok, `"For ten points each"` → flagged; bonus part with empty answer → `empty-answer` label `"Bonus 1"`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (reuse `itemNumbers`, `plainText`, `sortClues`). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat: export lint"`.

---

### Task 7: Database schema, locks and RLS

Prerequisite: Docker Desktop running. `npx supabase init` (creates `supabase/config.toml`; set `[auth] enable_signup = false`), `npx supabase start`.

**Files:** Create `supabase/migrations/0001_init.sql`, `supabase/tests/locks.test.sql`.

**Interfaces — Produces (SQL):**
- Tables:
  - `profiles(id uuid pk references auth.users on delete cascade, username text unique not null, display_name text not null, is_admin boolean not null default false)`
  - `packets(id uuid pk default gen_random_uuid(), name text not null, header text[] not null default '{}', show_bonus_difficulty boolean not null default true, created_at timestamptz default now(), updated_at timestamptz default now(), updated_by uuid references profiles(id) on delete set null)`
  - `packet_items(id uuid pk default gen_random_uuid(), packet_id uuid not null references packets on delete cascade, kind text not null check (kind in ('tossup','bonus','note')), section text not null check (section in ('tossups','bonuses')), position int not null, content jsonb not null, updated_at, updated_by)` plus check: `(kind <> 'tossup' or section = 'tossups') and (kind <> 'bonus' or section = 'bonuses')`.
  - `locks(lock_key text pk, packet_id uuid not null references packets on delete cascade, user_id uuid not null references profiles on delete cascade, acquired_at timestamptz not null default now(), heartbeat_at timestamptz not null default now())`
- Trigger on `packets` and `packet_items` update/insert: `updated_at = now(), updated_by = auth.uid()`.
- Functions (all `security definer`, `set search_path = public`, granted to `authenticated` only):
  - `holds_lock(p_key text) returns boolean` — row with `user_id = auth.uid()` and `heartbeat_at > now() - interval '60 seconds'`.
  - `acquire_lock(p_key text, p_packet uuid) returns uuid` — `insert … on conflict (lock_key) do update set user_id = auth.uid(), acquired_at = now(), heartbeat_at = now() where locks.user_id = auth.uid() or locks.heartbeat_at < now() - interval '60 seconds'`; then return the current `user_id` for the key (caller has it iff result = own id).
  - `heartbeat_lock(p_key text) returns boolean` — update heartbeat where `user_id = auth.uid()`; return found.
  - `release_lock(p_key text) returns void` — delete where `user_id = auth.uid()`.
  - `add_item(p_packet uuid, p_kind text, p_section text, p_content jsonb) returns uuid` — position = `coalesce(max(position),0)+1` in that section (take `pg_advisory_xact_lock(hashtext(p_packet::text))` first).
  - `reorder_section(p_packet uuid, p_section text, p_ids uuid[]) returns void` — raise `'packet lock required'` unless `holds_lock('packet:'||p_packet)`; set `section = p_section, position = ordinality` for each id (the kind/section check constraint rejects tossups in bonuses).
  - `delete_packet(p_id uuid) returns void` — raise `'packet in use'` if any lock for the packet with `user_id <> auth.uid()` and fresh heartbeat; else delete.
- RLS (enable on all four tables): `select` for `authenticated` everywhere. `packets`: insert `with check (true)`; update `using (holds_lock('packet:'||id))`; no delete policy (use `delete_packet`). `packet_items`: no insert policy (use `add_item`); update and delete `using (holds_lock('item:'||id))`. `locks`, `profiles`: no write policies (RPC / service role only).
- Realtime: `alter publication supabase_realtime add table packets, packet_items, locks;` and `alter table packet_items replica identity full; alter table locks replica identity full;`.

- [ ] **Step 1: Failing pgTAP tests** in `supabase/tests/locks.test.sql` (insert two users into `auth.users` + `profiles`; switch identity with `set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>"}'`):
  - `acquire free lock returns caller`.
  - `second acquire returns first holder` (user B acquiring A's fresh lock returns A's id, and A still holds it).
  - `stale lock can be taken` (set A's `heartbeat_at = now() - interval '61 seconds'` as superuser; B acquires → B).
  - `update without lock affects 0 rows` (B updates A-locked item's content → `0` rows; content unchanged).
  - `update with lock succeeds`.
  - `reorder requires packet lock` (`throws_ok` with `'packet lock required'`).
  - `tossup cannot move to bonuses` (`throws_ok` on reorder_section into `'bonuses'`).
  - `delete_packet refused while another user holds a lock` (`throws_ok 'packet in use'`), and succeeds once released.
  - `add_item appends` (two adds → positions 1, 2).
- [ ] **Step 2:** `npx supabase test db` → FAIL (relations missing).
- [ ] **Step 3:** Write `0001_init.sql`; `npx supabase db reset`.
- [ ] **Step 4:** `npx supabase test db` → all PASS.
- [ ] **Step 5:** `git commit -m "feat: database schema, locks and row-level security"`.

---

### Task 8: Supabase clients, login, user management library and CLI

**Files:** Create `src/lib/supabase/{browser.ts,server.ts,admin.ts}`, `src/lib/users/manage.ts`, `src/lib/users/__tests__/manage.test.ts`, `scripts/users.ts`, `src/app/login/page.tsx`, `src/middleware.ts`, `src/app/(app)/layout.tsx`, `src/app/(app)/account/actions.ts`.

**Interfaces — Produces:**
```ts
// supabase/browser.ts   export function supabaseBrowser(): SupabaseClient   (singleton, anon key)
// supabase/server.ts    export async function supabaseServer(): Promise<SupabaseClient>  (@supabase/ssr cookies)
// supabase/admin.ts     export function supabaseAdmin(): SupabaseClient  (service role; file starts with import 'server-only')
// users/manage.ts
export function usernameToEmail(username: string): string;   // lowercased + '@qb.invalid'
export function validateUsername(username: string): string | null; // null if ok; /^[a-z0-9_.-]{2,32}$/ after lowercasing, else message
export function generatePassword(): string;                   // 14 chars from 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', crypto random
export type UserRow = { id: string; username: string; displayName: string; isAdmin: boolean; lastSignInAt: string | null };
export async function createUser(admin: SupabaseClient, u: { username: string; displayName: string; password?: string; isAdmin?: boolean }): Promise<{ user: UserRow; password: string }>; // auth.admin.createUser({email, password, email_confirm:true}) + insert profile; deletes the auth user if the profile insert fails
export async function resetPassword(admin, username: string, password?: string): Promise<string>;
export async function removeUser(admin, username: string): Promise<void>;
export async function listUsers(admin): Promise<UserRow[]>;
export async function setAdmin(admin, username: string, isAdmin: boolean): Promise<void>;
export async function setDisplayName(admin, username: string, displayName: string): Promise<void>;
// account/actions.ts  'use server'  export async function changePassword(newPassword: string): Promise<{ error?: string }>  (min 8 chars; supabaseServer().auth.updateUser)
```
CLI `scripts/users.ts`: `add-user <username> "<Display Name>" [password]`, `reset-password <username> [password]`, `remove-user <username>`, `list-users`, `make-admin <username>`; prints `username: … / password: …` blocks ready to paste.
Login page: username + password fields → `signInWithPassword({ email: usernameToEmail(u), password })`; error text "Wrong username or password." Middleware redirects unauthenticated requests (except `/login`, `/api/keepalive`, static) to `/login`. `(app)/layout.tsx` loads the profile and renders the account menu (display name, change password, Admin link if `is_admin`, log out).

- [ ] **Step 1: Failing unit tests** in `manage.test.ts`: `usernameToEmail('Forrest')` → `'forrest@qb.invalid'`; `validateUsername('ok_name')` → `null`, `validateUsername('a')` and `('has space')` → string; `generatePassword()` length 14, only allowed chars, two calls differ; `createUser` with a fake admin client whose profile insert fails → `auth.admin.deleteUser` called with the new id.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual check** against local Supabase (`.env.local` from `npx supabase status`): `npm run users -- add-user alice "Alice A"` prints credentials; `npm run users -- make-admin alice`; `npm run dev`, log in at `/login` as alice → reaches `/`; wrong password shows the error; visiting `/` logged out redirects to `/login`. If GoTrue rejects `@qb.invalid`, switch the domain per Global Constraints.
- [ ] **Step 6:** `git commit -m "feat: username login, user management library and CLI"`.

---

### Task 9: Admin panel

**Files:** Create `src/app/(app)/admin/page.tsx`, `src/app/(app)/admin/actions.ts`, `src/app/(app)/admin/__tests__/requireAdmin.test.ts`.

**Interfaces:**
- Consumes: `manage.ts` functions, `supabaseServer`, `supabaseAdmin`.
- Produces (`'use server'` actions, each first calls `requireAdmin()`):
```ts
export async function requireAdmin(): Promise<{ userId: string }>; // throws 'Not authorized' unless signed in and profiles.is_admin
export async function adminListUsers(): Promise<UserRow[]>;
export async function adminAddUser(username: string, displayName: string, password?: string): Promise<{ username: string; password: string } | { error: string }>;
export async function adminResetPassword(username: string, password?: string): Promise<{ password: string } | { error: string }>;
export async function adminSetDisplayName(username: string, displayName: string): Promise<{ error?: string }>;
export async function adminSetAdmin(username: string, isAdmin: boolean): Promise<{ error?: string }>;  // error 'You can't remove your own admin access.' for self + false
export async function adminRemoveUser(username: string): Promise<{ error?: string }>;                  // error 'You can't remove yourself.' for self
```
Page: table (username, display name, admin, last sign-in) with row actions; "Add user" form; after add/reset a one-time panel shows `username` / `password` with a **Copy credentials** button (copies `Username: x\nPassword: y\nSite: <origin>`). Remove asks for confirmation (in-page confirm UI, not `window.confirm`). Non-admins get a 404 from the page.

- [ ] **Step 1: Failing tests** (mock `supabaseServer`): `requireAdmin` throws `'Not authorized'` with no session and with `is_admin:false`; resolves with `is_admin:true`; `adminSetAdmin(self,false)` returns the self-error; `adminRemoveUser(self)` returns the self-error.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement actions and page. **Step 4:** PASS.
- [ ] **Step 5: Manual check:** as alice add `bob`, copy credentials, log in as bob in a private window; bob sees no Admin link and `/admin` 404s; alice resets bob's password, old one fails; toggle bob admin on → link appears.
- [ ] **Step 6:** `git commit -m "feat: admin user management panel"`.

---

### Task 10: Packet list page

**Files:** Create `src/app/(app)/page.tsx`, `src/lib/data/mappers.ts`, `src/lib/data/packets.ts`, `src/lib/data/__tests__/mappers.test.ts`.

**Interfaces — Produces:**
```ts
// mappers.ts
export function packetFromRow(r: PacketRow): Packet;     // snake_case → camelCase
export function itemFromRow(r: ItemRow): PacketItem;
// packets.ts (browser client)
export async function createPacket(name: string): Promise<string>;   // returns id; header defaults to [name]
export async function renamePacket(id: string, name: string): Promise<void>; // acquire packet lock → update → release; throws 'Someone else is editing this packet' if lock held
export async function deletePacket(id: string): Promise<void>;       // rpc delete_packet; surfaces 'packet in use' as 'Someone is editing this packet right now.'
```
Page lists packets (name, tossup/bonus counts, last edited by + relative time), "New packet" (opens the editor), rename inline, delete with in-page confirmation.

- [ ] **Step 1: Failing tests:** `packetFromRow` / `itemFromRow` round-trip a sample row (including `show_bonus_difficulty` → `showBonusDifficulty`, `packet_id` → `packetId`).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual:** create, rename and delete a packet; delete while bob holds a lock in it shows the in-use message.
- [ ] **Step 6:** `git commit -m "feat: packet list"`.

---

### Task 11: Packet editor shell with live data

**Files:** Create `src/lib/data/usePacket.ts`, `src/app/(app)/packets/[id]/page.tsx`, `src/components/editor/ItemList.tsx`, `src/components/editor/LockBadge.tsx`, `src/lib/data/__tests__/applyChange.test.ts`.

**Interfaces — Produces:**
```ts
export type LockRow = { lockKey: string; packetId: string; userId: string; heartbeatAt: string };
export type Profiles = Map<string, { displayName: string; username: string }>;
export function applyChange<T extends { id: string }>(list: T[], ev: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new?: T; old?: Partial<T> }): T[];
export function usePacket(packetId: string): { packet: Packet | null; items: PacketItem[]; locks: LockRow[]; profiles: Profiles; loading: boolean; error: string | null };
export function addItem(packetId: string, kind: PacketItem['kind'], section: Section, content: unknown): Promise<string>; // rpc add_item
```
`usePacket` loads packet, items, locks, profiles, then subscribes to one channel with `postgres_changes` on `packets` (filter `id=eq.X`), `packet_items` and `locks` (filter `packet_id=eq.X` for INSERT/UPDATE; **DELETE events can't be filtered**, so subscribe to DELETE unfiltered and ignore ids not in the current list). Re-fetch everything on channel `SUBSCRIBED` after a reconnect.
Page layout: three columns (`ItemList` · editor slot · preview slot) at ≥ 1280 px; below that two columns and the preview slot is replaced by a "Preview PDF" button (Task 16/17 fill these). `ItemList`: header lines, then each item labeled `N. <answer plain text>` (tossup), `B N. <part answers joined with ' / '>` (bonus) or `Note: <first 40 chars>`, with `LockBadge` (red pill, initial + display name) when a fresh lock by another user exists; click selects (no lock). Buttons `+ Tossup`, `+ Bonus`, `+ Note` call `addItem` with `emptyTossup(myDisplayName)` etc. and select the new item.

- [ ] **Step 1: Failing tests** for `applyChange`: INSERT appends; UPDATE replaces by id; DELETE removes by `old.id`; DELETE of unknown id leaves the list unchanged; UPDATE of unknown id appends.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual (two browsers, alice and bob):** alice adds a tossup → appears in bob's list within ~1 s.
- [ ] **Step 6:** `git commit -m "feat: packet editor shell with realtime updates"`.

---

### Task 12: Lock hook

**Files:** Create `src/lib/locks/lockState.ts`, `src/lib/locks/useLock.ts`, `src/lib/locks/__tests__/lockState.test.ts`, `src/lib/locks/__tests__/useLock.test.ts`.

**Interfaces — Produces:**
```ts
// lockState.ts
export const STALE_MS = 60_000, HEARTBEAT_MS = 20_000, IDLE_MS = 600_000;
export function isFresh(lock: LockRow, now: number): boolean;
export function lockHolder(locks: LockRow[], key: string, now: number): string | null; // userId of fresh holder
export const itemKey = (id: string) => `item:${id}`, packetKey = (id: string) => `packet:${id}`;
// useLock.ts
export type LockStatus = 'idle' | 'acquiring' | 'held' | 'denied' | 'lost';
export function useLock(key: string | null, packetId: string): {
  status: LockStatus; holderId: string | null;
  acquire(): Promise<boolean>;  // rpc acquire_lock; held iff returned id === me
  release(): Promise<void>;
  touch(): void;                // call on every keystroke; resets the idle timer
};
```
Behavior: while `held`, heartbeat every `HEARTBEAT_MS`; a heartbeat returning false → `lost`. No `touch()` for `IDLE_MS` → `release()` (status `idle`). Key change or unmount → release. `pagehide` → best-effort release via `fetch(`${url}/rest/v1/rpc/release_lock`, { method:'POST', keepalive:true, headers:{apikey, Authorization:`Bearer ${accessToken}`, 'Content-Type':'application/json'}, body: JSON.stringify({p_key}) })`.

- [ ] **Step 1: Failing tests:** `isFresh` true at 59 s, false at 61 s; `lockHolder` ignores stale locks. `useLock` (fake timers + mocked `supabaseBrowser().rpc`): acquire returning my id → `held`; returning other id → `denied` with `holderId`; heartbeat returning false → `useLock reports lost`; no `touch()` for 600 s → `release_lock` called and status `idle`; `touch()` at 500 s postpones release.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat: lock acquire/heartbeat/idle-release hook"`.

---

### Task 13: Rich text field and tossup editor (with clue drag and autosave)

**Files:** Create `src/components/RichTextField.tsx`, `src/components/editor/{TossupEditor,ClueList,AnswerFields,SaveStatus}.tsx`, `src/lib/data/useAutosave.ts`, `src/lib/data/__tests__/useAutosave.test.ts`.

**Interfaces — Produces:**
```ts
// RichTextField.tsx
export function RichTextField(props: { value: RichText; onChange(v: RichText): void; readOnly: boolean; onFocus(): void; placeholder?: string; showPowerButton?: boolean }): JSX.Element;
// TipTap with Document, Paragraph, Text, Italic, Bold, Underline, History and a custom `gray` Mark (renders <span class="pron">).
// Toolbar: I, B, U, Gray, Required (toggles bold+underline together), and "(*)" (inserts the text "(*)") when showPowerButton.
// Enter key does not create new paragraphs (single paragraph field). Pasted content keeps only the four marks.
// useAutosave.ts
export type SaveState = 'saved' | 'saving' | 'error' | 'lock-lost';
export function useAutosave<T>(value: T, save: (v: T) => Promise<'ok' | 'denied' | 'error'>, opts?: { delayMs?: number }): { state: SaveState; flush(): Promise<void> };
// TossupEditor.tsx
export function TossupEditor(props: { item: PacketItem & { kind: 'tossup' }; lock: ReturnType<typeof useLock> }): JSX.Element;
```
Save = `update packet_items set content = … where id = …` with `.select('id')`; zero rows returned → `'denied'` (RLS) → state `lock-lost`. `delayMs` default 1500. `flush()` is awaited before `release()`.
TossupEditor: focusing any field → `lock.acquire()` (if `denied`, field stays read-only and a `LockBadge` shows the holder). Every change calls `lock.touch()`. Fields: moderator note, `ClueList`, `AnswerFields` (answer, accept, prompt on, reject, notes), author/editor text inputs, "Done" (flush + release), delete (in-page confirm; `delete from packet_items` under the item lock). `ClueList`: rows sorted by `sortClues`; each row = drag handle + difficulty number input (≥ 0, step any) + `RichTextField` with power button; the list re-sorts when a number input blurs; `@dnd-kit/sortable` drop → `renumberInOrder`; "+ Clue" adds `newClue(max+1)`; row delete button. When `lock.status === 'lost'` or save state is `lock-lost`: banner "Not saved — someone else has this question now. Copy your text before leaving.", all fields read-only, local text kept as-is.

- [ ] **Step 1: Failing tests** for `useAutosave` (fake timers): value change saves once after 1500 ms; rapid changes coalesce into one save of the last value; save returning `'denied'` → `lock-lost`; `'error'` → `error` and retried on the next change; `flush()` saves immediately.
- [ ] **Step 2:** FAIL. **Step 3:** Implement `useAutosave`, then the components. **Step 4:** PASS.
- [ ] **Step 5: Manual (alice + bob):** alice clicks into a clue → bob sees the red badge on that tossup and his fields are read-only; alice types → bob sees text update after autosave; alice drags clue 3 above clue 1 → numbers become 0,1,2 in the new order; changing a number to 0.5 and blurring re-sorts; italic / Required / Gray / (*) buttons work; after "Done" bob can edit.
- [ ] **Step 6:** `git commit -m "feat: rich text field and tossup editor with clue drag and autosave"`.

---

### Task 14: Bonus, note and packet header editors

**Files:** Create `src/components/editor/{BonusEditor,NoteEditor,HeaderEditor}.tsx`.

**Interfaces:**
- Consumes: `RichTextField`, `AnswerFields`, `useLock`, `useAutosave`, `newClue`-style id generation (`crypto.randomUUID()`), `packetKey`.
- Produces: `BonusEditor({ item, lock })`, `NoteEditor({ item, lock })`, `HeaderEditor({ packet })` (uses its own `useLock(packetKey(packet.id), packet.id)`).

BonusEditor: moderator note, lead-in (`RichTextField`), parts list (drag to reorder via dnd-kit — plain array order, no renumbering; each part: e/m/h select, value number (default 10), text, `AnswerFields`; "+ Part", delete part), author/editor. NoteEditor: one `RichTextField`. HeaderEditor: textarea, one line per header line, plus the "Show bonus difficulty ([10e])" checkbox; saves `packets.header` / `show_bonus_difficulty` under the packet lock.

- [ ] **Step 1:** Implement.
- [ ] **Step 2: Manual:** add a bonus, edit all fields, drag part 3 to the top, toggle difficulty checkbox in the header editor; bob sees locks/badges for the bonus and the header; `npm test` still PASS; `npm run build` succeeds.
- [ ] **Step 3:** `git commit -m "feat: bonus, note and header editors"`.

---

### Task 15: Drag to reorder packet items

**Files:** Modify `src/components/editor/ItemList.tsx`; create `src/lib/data/reorder.ts`, `src/lib/data/__tests__/reorder.test.ts`.

**Interfaces — Produces:**
```ts
export function computeMove(items: PacketItem[], activeId: string, overId: string): { section: Section; ids: string[] }[] | null;
// returns the section(s) to rewrite with their full new id order; null if the move is not allowed
// (tossup → bonuses, bonus → tossups). A note moved across sections → two entries (old section without it, new section with it).
export async function persistMove(packetId: string, moves: { section: Section; ids: string[] }[]): Promise<void>; // rpc reorder_section per entry
```
On drag start: `acquire` the packet lock (`useLock(packetKey(id))`); if denied, cancel the drag and show a tooltip "<Name> is rearranging this packet". Drop → optimistic local order → `persistMove` → release lock. Drag handles disabled while another user holds the packet lock (shown from `lockHolder`).

- [ ] **Step 1: Failing tests:** moving tossup 3 above tossup 1 → one entry `tossups: [t3,t1,t2]`; tossup onto a bonus → `null`; note from tossups into bonuses → two entries with correct orders; drop on itself → `null`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual:** reorder in alice's window → bob's list and numbering update; while alice drags, bob's handles are disabled.
- [ ] **Step 6:** `git commit -m "feat: drag to reorder packet items"`.

---

### Task 16: Live preview pane and responsive layout

**Files:** Create `src/components/preview/LayoutHtml.tsx`, `src/components/preview/__tests__/LayoutHtml.test.tsx`; modify `src/app/(app)/packets/[id]/page.tsx`.

**Interfaces — Produces:**
```ts
export function ParagraphsHtml(props: { paragraphs: Paragraph[] }): JSX.Element; // <p> per paragraph; runs → <span> with bold/italic/underline/gray (#888) styles; Times-like serif
export function LayoutHtml(props: { layout: PacketLayout }): JSX.Element;         // full packet (used on narrow screens in a modal "Preview")
```
Right pane shows `ParagraphsHtml` of `layoutItem(selected, items, packet.showBonusDifficulty)` from the *live local* (unsaved) content while editing, so it updates as you type. Below 1280 px the pane is hidden; a "Preview" button opens `LayoutHtml` of the whole packet in a modal.

- [ ] **Step 1: Failing test:** rendering a tossup paragraph with power → the text before and including `(*)` is inside elements with `font-weight: bold`, the rest isn't; gray run has `color: #888`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual:** typing updates the preview immediately; resizing below 1280 px switches to the button.
- [ ] **Step 6:** `git commit -m "feat: live preview pane"`.

---

### Task 17: PDF export with lint dialog

**Files:** Create `public/fonts/Tinos-{Regular,Bold,Italic,BoldItalic}.ttf` (download from the Google Fonts GitHub repo, `ofl`/`apache` folder for Tinos; Apache-2.0), `src/lib/pdf/PacketPdf.tsx`, `src/lib/pdf/exportPdf.ts`, `src/components/editor/ExportDialog.tsx`, `src/lib/pdf/__tests__/exportPdf.test.ts`.

**Interfaces — Produces:**
```ts
export function PacketPdf(props: { layout: PacketLayout }): JSX.Element; // react-pdf <Document><Page size="LETTER" style={{padding:72, fontFamily:'Tinos', fontSize:12}}>
export async function buildPdfBlob(layout: PacketLayout): Promise<Blob>;  // pdf(<PacketPdf/>).toBlob()
export async function exportPacketPdf(packet: Packet, items: PacketItem[]): Promise<void>; // downloads `${packet.name}.pdf` (filename sanitized of / \ : * ? " < > |)
export function ExportDialog(props: { packet: Packet; items: PacketItem[]; onClose(): void; onJump(itemId: string): void }): JSX.Element;
```
`Font.register({ family: 'Tinos', fonts: [{src:'/fonts/Tinos-Regular.ttf'}, {src:'/fonts/Tinos-Bold.ttf', fontWeight:'bold'}, {src:'/fonts/Tinos-Italic.ttf', fontStyle:'italic'}, {src:'/fonts/Tinos-BoldItalic.ttf', fontWeight:'bold', fontStyle:'italic'}] })`; disable hyphenation (`Font.registerHyphenationCallback(w => [w])`). Header: bold lines. `heading`: bold. `pageBreak`: `<View break/>`. Item blocks: `<View wrap={false} style={{marginBottom: 14}}>`; note items get a top rule (half-width, 0.5 pt) and spacing. Runs → nested `<Text>` with `fontWeight`/`fontStyle`/`textDecoration:'underline'`/`color:'#888'`.
ExportDialog: checkbox "Check for “For 10 points”" (default checked) → `lintPacket`; issues list (label + message, click → `onJump`); buttons "Export anyway" / "Cancel"; with zero issues the export runs immediately.

- [ ] **Step 1: Failing test:** `exportPdf.test.ts` — `sanitizeFilename('A/B: C?')` → `'A-B- C-'` (export `sanitizeFilename(name: string): string` too).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual fixture check:** recreate tossups 1, 2 and 5 of `All-Star Game.pdf` (including `Zhōngwén`, `Ağca`, curly quotes) plus one bonus; export; open the PDF next to the reference: bold stops at `(*)`, answer line underline/bold, gray pronunciation guide, `<Author>` line, no question split across a page, accented characters correct, bonuses on a new page under "Bonuses". Lint: remove "For 10 points" from a last clue → dialog lists it; uncheck the box → no longer listed.
- [ ] **Step 6:** `git commit -m "feat: PDF export with lint"`.

---

### Task 18: Keep-alive cron, README and deploy

**Files:** Create `src/app/api/keepalive/route.ts`, `src/app/api/keepalive/__tests__/route.test.ts`, `vercel.json`, `README.md`.

**Interfaces — Produces:** `GET /api/keepalive` → 401 unless `Authorization === \`Bearer ${process.env.CRON_SECRET}\``; otherwise runs `supabaseAdmin().from('packets').select('id').limit(1)` and returns `{ ok: true }`. `vercel.json`: `{ "crons": [{ "path": "/api/keepalive", "schedule": "0 12 * * *" }] }`.

- [ ] **Step 1: Failing tests:** missing/wrong header → 401; correct header (mocked admin client) → 200 `{ ok: true }`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** README: local dev (Docker, `npx supabase start`, `.env.local`, `npm run dev`); production setup — create Supabase project, `npx supabase link` + `npx supabase db push`, Auth settings: disable sign-ups, disable email confirmations; Vercel project env vars (the four from `.env.example`; `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` not exposed to the browser); first admin: `npm run users -- add-user <you> "<Name>"` then `make-admin <you>` with `.env.local` pointed at production; everything else via `/admin`.
- [ ] **Step 6:** `git commit -m "feat: keep-alive cron and deployment docs"`.

---

### Task 19: Two-user end-to-end test

**Files:** Create `playwright.config.ts`, `e2e/locks.spec.ts`, `e2e/global-setup.ts`.

`global-setup.ts` uses `createUser` against the local Supabase to create `e2e_alice` / `e2e_bob` with known passwords (removing them first if present). `webServer: npm run dev`.

- [ ] **Step 1: Write tests** (two browser contexts):
  - `second editor sees lock and cannot type`: alice creates a packet + tossup and clicks into the first clue; bob opens the packet → lock badge with "Alice" on that tossup within 3 s; bob's clue field is not editable.
  - `edits appear for the other user`: alice types "Hello (*) world"; within 4 s bob's list/preview shows it, with "Hello (*)" bold in the preview.
  - `lock released on Done`: alice clicks Done → bob can click in and type.
  - `lost lock shows banner`: alice holds the lock; test sets alice's lock `heartbeat_at` 2 minutes back via the service-role client and calls `acquire_lock` as bob; alice types → banner "Not saved — someone else has this question now." appears and her text is still visible.
- [ ] **Step 2:** `npx playwright install chromium && npm run e2e` → all PASS (fix any real bugs found through the owning task's code).
- [ ] **Step 3:** `git commit -m "test: two-user lock end-to-end tests"`.

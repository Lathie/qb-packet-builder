# Review Comments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Threaded, resolvable review comments anchored to clues / answer / lead-in / parts / whole question, shown in a Comments tab beside the print preview, with open counts in the item and packet lists.

**Architecture:** New `comments` table outside the lock system, guarded by RLS + column grants + one security-definer resolve function, published to Realtime. Pure helpers turn rows into ordered threads and labels; a `useComments` hook mirrors `usePacket`'s load-then-subscribe pattern; the right pane gains tabs.

**Tech Stack:** existing (Next.js 16, Supabase local, TipTap, dnd-kit, Vitest, pgTAP via `npm run test:db`, Playwright).

**Spec:** `docs/superpowers/specs/2026-12-10-review-comments-design.md` (builds on `2026-12-10-qb-packet-builder-design.md`).

## Global Constraints

- Do not deploy. Work on branch `comments` off `main`.
- Commenting never touches item/packet locks.
- Comments are never rendered in the PDF or preview text.
- Comment body: plain text, trimmed, 1–4000 chars (DB check + client).
- Quote: plain text of the anchor at creation, max 80 chars, longer → first 79 chars + "…"; '' for whole-question.
- Thread order: question → clues (print order, `sortClues`) → answer; bonus: bonus → lead-in → parts (array order); deleted anchors last; oldest first within an anchor.
- Open count = unresolved thread roots.
- Removed author displays as "Former member".
- Realtime: subscribe only after `realtime.setAuth(session token)`, unique channel name per subscription; DELETE events unfiltered (ignore unknown ids).

## Review Focus

1. **Clue deleted after commenting** → thread still listed last as "Deleted clue" with its quote (T2 test `deleted clue anchor`).
2. **Clue reordered/renumbered after commenting** → label follows the clue's new print position (T2 test `label follows reorder`).
3. **Author removed** → "Former member", not a crash (T2 test `authorName of removed user`).
4. **Blank or whitespace-only comment** → Post disabled client-side; DB rejects '' (T1 pgTAP `empty body rejected`).
5. **Someone else resolves/deletes while you're looking** → your panel and counts update live (T6 e2e `resolve updates the other user live`).

---

### Task 1: Comments table, permissions, realtime

**Files:** Create `supabase/migrations/20261210010000_comments.sql`, `supabase/tests/comments.test.sql`.

**Interfaces — Produces (SQL):** table `public.comments` exactly as in the spec's Data section; trigger `comments_reply_check` (before insert): if `parent_id` not null, the parent must exist, have `parent_id is null`, and the same `item_id`; then copy the parent's `packet_id`, `anchor_kind`, `anchor_id`, `quote` onto the reply. Before-insert also checks `packet_id = (select packet_id from packet_items where id = item_id)` (raise `'item not in packet'`). Indexes on `item_id`, `packet_id`. RLS: select authenticated; insert with check `author_id = auth.uid()`; update using/with check `author_id = auth.uid()` plus `revoke update on comments from authenticated; grant update (body, edited_at) on comments to authenticated`; delete using `author_id = auth.uid() and not exists (select 1 from comments r where r.parent_id = comments.id)`. Function `set_comment_resolved(p_id uuid, p_resolved boolean) returns void` security definer: raise `'not a thread'` if row is a reply; sets `resolved_at = case when p_resolved then now() end`, `resolved_by = case when p_resolved then auth.uid() end`; granted to authenticated only. `revoke all on comments from anon`. Realtime: `replica identity full`, add to `supabase_realtime`.

- [ ] **Step 1: Failing pgTAP** `comments.test.sql` (users `_pgtap_c_alice` / `_pgtap_c_bob`, a packet, a tossup; alice holds the item lock via `acquire_lock`): `bob can comment while alice holds the lock`; `empty body rejected` (throws 23514); `author_id must be self` (insert as bob with alice's id → 42501); `bob cannot edit alice's comment` (0 rows); `alice cannot change anchor_kind` (throws 42501 — column grant); `anyone can resolve` (bob resolves alice's root → resolved_by = bob); `reopen clears` ; `resolve a reply is refused` ('not a thread'); `reply copies anchor and quote`; `reply to another item's thread refused`; `root with replies cannot be deleted` (0 rows); `deleting the item deletes comments`.
- [ ] **Step 2:** `npm run test:db` → FAIL (relation missing).
- [ ] **Step 3:** Write the migration; `npx supabase db reset` (then re-create local users: `npm run users -- add-user alice "Alice Anders" alicepass123`, `make-admin alice`, `add-user bob "Bob Barker" bobpass1234`).
- [ ] **Step 4:** `npm run test:db` → ALL DB TESTS PASSED.
- [ ] **Step 5:** Commit `feat: comments table and permissions`.

---

### Task 2: Comment model and pure helpers

**Files:** Create `src/lib/comments/model.ts`, `src/lib/comments/__tests__/model.test.ts`.

**Interfaces — Produces:**
```ts
export type AnchorKind = 'question' | 'clue' | 'answer' | 'leadin' | 'part';
export type Anchor = { kind: AnchorKind; id: string | null };
export type Comment = {
  id: string; packetId: string; itemId: string; parentId: string | null;
  anchor: Anchor; quote: string; body: string; authorId: string | null;
  createdAt: string; editedAt: string | null; resolvedAt: string | null; resolvedBy: string | null;
};
export type CommentRow = { id: string; packet_id: string; item_id: string; parent_id: string | null; anchor_kind: AnchorKind; anchor_id: string | null;
  quote: string; body: string; author_id: string | null; created_at: string; edited_at: string | null; resolved_at: string | null; resolved_by: string | null };
export type Thread = { root: Comment; replies: Comment[] };
export function commentFromRow(r: CommentRow): Comment;
export function anchorLabel(anchor: Anchor, item: PacketItem): string; // "Question" | "Clue n" (1-based print order) | "Answer" | "Lead-in" | "Part n" | "Deleted clue" | "Deleted part"
export function makeQuote(item: PacketItem, anchor: Anchor): string;   // plainText of clue text / tossup answer / leadin / part text; '' for question
export function orderThreads(comments: Comment[], item: PacketItem): { open: Thread[]; resolved: Thread[] };
export function openCounts(comments: Comment[]): Map<string, number>;  // itemId → unresolved roots
export function authorName(authorId: string | null, profiles: Map<string, { displayName: string }>): string; // "Former member" if null/unknown
```

- [ ] **Step 1: Failing tests:** `commentFromRow` maps all fields; `anchorLabel` → "Question", "Clue 2" for the clue that prints second, "Answer", "Lead-in", "Part 3"; `label follows reorder` (renumber the clue to 0 → "Clue 1"); `deleted clue anchor` (id not in clues → "Deleted clue"; part → "Deleted part"); `makeQuote` truncates a 100-char clue to 80 with "…" and returns '' for question; `orderThreads` puts question → clues in print order → answer, oldest first within an anchor, deleted anchors last, replies grouped under roots in time order, resolved split out; bonus order bonus → lead-in → parts; `openCounts` counts unresolved roots only (replies and resolved don't count); `authorName of removed user` → "Former member".
- [ ] **Step 2:** `npx vitest run src/lib/comments` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat: comment model and ordering helpers`.

---

### Task 3: Comments data hook and actions

**Files:** Create `src/lib/comments/useComments.ts`, `src/lib/comments/actions.ts`; modify `src/lib/data/usePacket.ts` (extract the "setAuth then subscribe" start into `subscribeAuthed(sb, name, configure, onSubscribed): () => void`, reused by both hooks).

**Interfaces — Produces:**
```ts
export function useComments(packetId: string): { comments: Comment[]; error: string | null };
// actions.ts — all throw Error(message) on failure
export async function addComment(c: { packetId: string; itemId: string; anchor: Anchor; quote: string; body: string }): Promise<void>;
export async function replyTo(root: Comment, body: string): Promise<void>;            // inserts with parent_id; trigger copies anchor
export async function editComment(id: string, body: string): Promise<void>;          // update body + edited_at = now
export async function deleteComment(id: string): Promise<void>;                      // 0 rows → Error('Comments with replies can’t be deleted — resolve it instead.')
export async function setResolved(id: string, resolved: boolean): Promise<void>;     // rpc set_comment_resolved
export function cleanBody(s: string): string | null;                                 // trimmed; null if empty or > 4000 chars
```
`useComments` loads `comments` where `packet_id = X`, then subscribes INSERT/UPDATE (filter `packet_id=eq.X`) and DELETE (unfiltered) and applies `applyChange`.

- [ ] **Step 1: Failing tests** `src/lib/comments/__tests__/actions.test.ts`: `cleanBody('  hi ')` → 'hi'; `cleanBody('   ')` → null; 4001 chars → null.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (refactor usePacket onto `subscribeAuthed`; its tests and the e2e suite must stay green). **Step 4:** `npm test` PASS; `npm run e2e` PASS.
- [ ] **Step 5:** Commit `feat: comments data hook and actions`.

---

### Task 4: Comments panel

**Files:** Create `src/components/comments/CommentsPanel.tsx`, `src/components/comments/ThreadCard.tsx`, `src/components/comments/Composer.tsx`; modify `src/components/editor/PacketEditor.tsx` (right pane tabs, narrow-screen "Comments" button + modal, highlight + composer-anchor state).

**Interfaces — Produces:**
```ts
export function CommentsPanel(props: { item: PacketItem | null; comments: Comment[]; profiles: Profiles; meId: string;
  composeAnchor: Anchor | null; onComposeDone(): void; onHighlight(a: Anchor | null): void }): JSX.Element;
```
PacketEditor state: `rightTab: 'preview' | 'comments'` (kept across selections), `highlight: Anchor | null`, `composeAnchor: Anchor | null`. Tab label `Comments (n)` with n = open threads on the selected item. Card: author, relative time, `anchorLabel`, quote (italic serif), body (preserve line breaks), "(edited)", replies, actions (Reply; Resolve/Reopen; Edit/Delete for own). Delete asks via in-page confirm. "Show resolved (k)". Composer: textarea + Post (disabled when `cleanBody` is null), Cmd/Ctrl+Enter posts, Esc cancels; heading "Comment on {anchorLabel}". Hover/focus on a card → `onHighlight(root.anchor)`, leave → null. Empty item: "No comments yet." Nothing selected: "Pick a question to see its comments."

- [ ] **Step 1: Failing component test** `src/components/comments/__tests__/CommentsPanel.test.tsx` (render with fixtures, no network): shows "Clue 2" label and the quote; resolved thread hidden until "Show resolved (1)" clicked; Edit/Delete only on my comments; Post disabled for whitespace.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual (Chrome):** alice posts on the question, replies, edits, resolves, reopens; bob (DB-side insert or second window) sees updates live.
- [ ] **Step 6:** Commit `feat: comments side panel`.

---

### Task 5: Bubbles in the editor and counts in the lists

**Files:** Create `src/components/comments/CommentBubble.tsx`; modify `ClueList.tsx`, `AnswerFields.tsx` usage in `TossupEditor.tsx`, `BonusEditor.tsx` (lead-in, parts), `ItemList.tsx`, `src/app/(app)/PacketList.tsx`.

**Interfaces — Produces:**
```ts
export function CommentBubble(props: { count: number; label: string; onClick(): void }): JSX.Element;
// count > 0 → blue pill with count; 0 → "+" shown on row hover/focus-within; aria-label `${count} open comments on ${label}` / `Comment on ${label}`
```
Editors receive `openByAnchor: (a: Anchor) => number`, `onComment(a: Anchor) => void`, `highlight: Anchor | null` (highlighted row gets `bg-signal-soft`). `onComment` sets `rightTab='comments'` and `composeAnchor` (narrow screens: opens the comments modal). ItemList shows `openCounts` pill after each label. PacketList query adds `comments(parent_id, resolved_at)` and shows "n open comments" when n > 0.

- [ ] **Step 1: Failing test** `src/components/comments/__tests__/CommentBubble.test.tsx`: count 0 → button named "Comment on Clue 2"; count 3 → text "3" and name "3 open comments on Clue 2".
- [ ] **Step 2:** FAIL. **Step 3:** Implement bubble + wiring. **Step 4:** `npm test` PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5: Manual (Chrome):** "+" on clue 2 opens composer "Comment on Clue 2"; posting shows "1" bubble on that row and a count in the list; hovering the card highlights the row; packet list shows "1 open comment".
- [ ] **Step 6:** Commit `feat: comment bubbles and open counts`.

---

### Task 6: End-to-end

**Files:** Create `e2e/comments.spec.ts`.

- [ ] **Step 1: Write tests** (reuse `e2e/support.ts`):
  - `bob comments while alice edits`: alice `startEditing`; bob clicks the clue-1 bubble, types "Too easy?", Post; alice's Comments tab count becomes 1 and the card shows "Clue 1" and "Too easy?"; alice still holds the lock (Done visible).
  - `resolve updates the other user live`: alice resolves; bob's item-list pill disappears and his card moves under "Show resolved (1)".
- [ ] **Step 2:** `npm run e2e` → all pass (fix real bugs in the owning task's code).
- [ ] **Step 3:** Commit `test: comments end-to-end`.

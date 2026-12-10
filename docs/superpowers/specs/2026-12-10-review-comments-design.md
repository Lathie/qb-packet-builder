# Review comments — Design

Date: 2026-12-10
Status: draft for approval
Builds on: `2026-12-10-qb-packet-builder-design.md`

## Intent

Writers review each other's questions by leaving notes on specific clues
(or the answer line, or the whole question), and the writer fixes them and
marks them resolved. Feedback lives next to the text instead of in a group
chat. Review is informal: "leave notes and fix them", no sign-off workflow.

## Goals

- Comment on a specific part of a question; reply; resolve / reopen.
- Comment even while someone else holds the question's edit lock.
- See open comments at a glance: per question in the list, per packet on the
  packet list.
- Live updates, like edits.

## Non-goals

- Per-question status / approval workflow.
- Notifications (email or in-app), @mentions.
- Comments in the PDF (never printed).
- Comments on the packet header.

## Anti-goals

- Comments that silently disappear when the text they're on changes.
- Commenting blocked by someone else editing.
- One person editing or deleting someone else's comment.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Inline: bubble per clue, thread expands under the clue | Feedback right at the text; long threads push the editor around. |
| **B (chosen by owner)** | Side panel: right pane gets Preview / Comments tabs; comments in clue order with a quote; hover highlights the clue | Editor stays compact; you glance between panes and lose the preview while reading comments. |

Data side had one sensible shape: a separate `comments` table outside the
item-lock system, threads one level deep, realtime like everything else.

## Decided by the owner

- Side panel (B).
- Comments can be resolved; resolved threads hide behind "Show resolved".
- Everything in the playback below ("Looks good").

## Behaviour

### Anchors — what a comment is about
- Tossup: the whole question, any clue, or the answer line (answer +
  accept/prompt/reject/notes).
- Bonus: the whole bonus, the lead-in, or any part.
- Note: the whole note.
- Each new thread stores a **quote**: the plain text of what it's about at
  the time, cut to 80 characters with "…" (empty for whole-question).
- If the anchored clue/part no longer exists, the thread still shows,
  labelled "on a deleted clue" / "on a deleted part", with its quote.
  Clue/part ids are stable across reordering and renumbering, so moving a
  clue never detaches its comments.

### Threads
- A thread = one top-level comment + replies (one level; replying to a reply
  replies to the thread).
- Anyone signed in can start threads, reply, and resolve or reopen a thread.
  The card shows "Resolved by X".
- You can edit or delete only your own comments. Edited comments show
  "(edited)". A top-level comment that has replies can't be deleted (resolve
  it instead) **[call]**. Deleting a question deletes its comments.
- Comment text is plain text (no formatting), 1–4000 characters **[call]**.

### The panel
- The right pane has two tabs: **Preview** and **Comments (n)** where n =
  open threads on the selected item. Tab choice is remembered while you move
  between questions **[call]**.
- Threads are listed in question order: whole-question first, then
  clues in print order (sorted difficulty), then the answer line; for bonuses
  whole-bonus, lead-in, then parts in order. Within an anchor, oldest first.
  Deleted-anchor threads go last.
- Each thread card: author, relative time, anchor label ("Clue 3", "Answer",
  "Part 2", "Question"), the quote in italics, the body, replies, and
  Reply / Resolve (or Reopen) / Edit / Delete as allowed.
- Hovering (or keyboard-focusing) a card highlights its clue/field in the
  editor (soft blue background).
- "Show resolved (k)" at the bottom expands resolved threads, greyed.
- A composer at the top: "Comment on the question". Starting a comment on a
  clue happens from the editor (below).
- With nothing selected, the Comments tab says "Pick a question to see its
  comments" **[call]**.
- Narrow screens (< 1280px): a "Comments" button next to "Preview packet"
  opens the panel in a modal.

### In the editor
- Every clue row, the answer block, bonus lead-in and each bonus part gets a
  small bubble at its right edge: the open-thread count (blue) if any,
  otherwise a "+" that appears on hover/focus. Clicking it switches the right
  pane to Comments and opens a composer pre-set to that anchor.
- Bubbles work whether or not you hold the edit lock (they're not part of
  the editable fields).

### Counts elsewhere
- Item list: each question shows its open-thread count after the label
  (small blue pill), next to any lock light.
- Packet list: "n open comments" next to the tossup/bonus counts when n > 0.

## Data

```
comments
  id uuid pk default gen_random_uuid()
  packet_id uuid not null → packets on delete cascade
  item_id uuid not null → packet_items on delete cascade
  parent_id uuid null → comments on delete cascade      -- null = thread root
  anchor_kind text not null check in ('question','clue','answer','leadin','part')
  anchor_id text null                                  -- clue/part id; null otherwise
  quote text not null default ''
  body text not null check (char_length(body) between 1 and 4000)
  author_id uuid null → profiles on delete set null    -- removed user → "Former member"
  created_at timestamptz default now()
  edited_at timestamptz null
  resolved_at timestamptz null                         -- roots only
  resolved_by uuid null → profiles on delete set null
```

- Replies copy their root's `item_id`, `packet_id`, anchor; a trigger enforces
  that a reply's parent is a root of the same item.
- Index on `(item_id)` and `(packet_id)`.

### Permissions (RLS + grants)
- select: any signed-in user.
- insert: `author_id = auth.uid()`; `packet_id` must match the item's packet.
- update: author only, and only `body` and `edited_at`
  (`grant update (body, edited_at)`, not the whole row).
- delete: author only, and refused for a root that has replies.
- resolve/reopen: `set_comment_resolved(p_id uuid, p_resolved boolean)`,
  security definer, roots only, sets `resolved_at/resolved_by` (or clears).
- No edit lock involved anywhere.
- Realtime: add to `supabase_realtime`, `replica identity full`.

## Pure helpers (unit-tested)
- `anchorLabel(comment, item)` → "Question" / "Clue 3" / "Answer" / "Lead-in" /
  "Part 2" / "Deleted clue" / "Deleted part" (clue numbers = print order).
- `makeQuote(item, anchor)` → ≤80-char plain-text quote.
- `orderThreads(comments, item)` → `{ open: Thread[], resolved: Thread[] }`
  in the panel order above; `Thread = { root, replies }`.
- `openCounts(comments)` → `Map<itemId, number>` of unresolved roots.

## Tests
- pgTAP: comment while another user holds the item lock; can't edit/delete
  someone else's comment; can't change columns other than body; anyone can
  resolve/reopen via the function; can't delete a root with replies; a reply
  to another item's thread is refused; deleting the item deletes comments.
- Unit: the four helpers above (incl. deleted anchors, reordered clues).
- e2e: Bob comments on clue 2 while Alice holds the lock; Alice sees it live
  with its quote; Alice resolves it and the list count drops to 0.

## Left to the builder
- Component structure, exact styling within the existing design tokens.
- How the highlight is wired between panel and editor.
- Reusing `usePacket`'s channel for comments vs a second subscription.

## Why

Each Kickoff editor has a page of its own over the one room stored under `kickoff:v1`, and every page writes that whole room back. A page only re-reads storage when the person comes back to it, so a page that is not in front writes its stale copies of the other three editors over what their pages stored — which is exactly the demo's own beat, an agent writing into the Plan tab while the person is on the board. On the live site, after an agent had written into all four tabs in turn, the stored room held one editor's work: revision 4, the Page's three records, the plan back at the sample's events and an empty diagram.

## What Changes

- A page holding one editor writes its own slot and nothing else: at write time it reads the stored room, replaces `surfaces.<its editor>` with its own, appends the edit records it produced since its last read or write, and moves the stored revision by one, keeping the launch, the layout, the focused pane and the other three slots as the key holds them. It then holds the room it wrote, so what it kept is on its screen too and its next return still has something to read.
- A key that holds no room while such a page has one is another tab's "Start over": the page writes nothing and goes on showing what it holds, and it empties when the person comes back to it, the way it does whenever it returns to a key that has been cleared.
- `/kickoff` goes on writing the whole room: it holds every editor, so every slot is its own to write.
- `bun run qa:tabs` writes through two tabs with neither of them in front and reads both writes back in the room.

## Non-goals

- Merging inside a slot: two pages holding the same editor still last-write-wins on that editor's own document.
- Reading the room on the `storage` event, or any write path that does not start with a change in the page.
- Any change to freshening, to the room's tools, to what a page registers, or to the stored shape and its version.

## Demo beat

An agent writes into the Brief tab and then into the Plan tab, with neither of them in front. The board reads `kickoff:v1` when it is opened and when the person comes back to it, as every page of the room does, and never while it is the page in front — so the beat is the return: a board opened or come back to after the two writes shows both, its `kickoff.snapshot` reads both writes and both records, and the revision has moved twice.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `kickoff-tabs`: a page holding one editor writes its own slot into the stored room rather than the whole room; the room keeps writing every slot.
- `kickoff-room`: the room's own write is named as what it has always been — the whole room it holds — beside the slot a page holding one editor writes.

## Impact

- Changed: `src/kickoff/lib/store.tsx` (`persist`, `freshenOnReturn`, `StoredMark`, `RoomStoreProvider`), `src/kickoff/lib/room.ts` (`sameSlot` exported, the `merged` action `reduce` takes), `src/kickoff/components/SurfaceRoom.tsx`, `test/kickoff/harness.tsx`, `test/kickoff/tabs.test.tsx`, `test/kickoff/store.test.ts`, `scripts/qa/tabs.mjs`, `README.md`.
- Unchanged: the stored key and version, every surface's tools and adapters, the room's own tools, and the panel's catalog.

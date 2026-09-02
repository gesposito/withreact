## Context

One room lives under `kickoff:v1`, and five pages read and write it: `/kickoff` with all four editors on the grid, and `/kickoff/brief`, `/kickoff/diagram`, `/kickoff/page` and `/kickoff/plan` with one each. `src/kickoff/lib/store.tsx` gives every page the same two halves:

- `persist` debounces a write of `serialize(store.getState())` — the whole room — half a second after a change, and removes the key while the room is empty.
- `freshenOnReturn` re-reads the key when the person comes back to the page, comparing the stored string against a `StoredMark` — the exact value the page last read or wrote — rather than against a revision, because the revision counts the changes made in a page, not the writes to the key.

A page therefore holds a copy of all four slots and only refreshes it on return, so a page that is not in front writes its stale three over what the other pages stored. See proposal.md — Why.

## Goals / Non-Goals

**Goals:**
- A page holding one editor stores what it owns and leaves the rest of the key as it finds it, whether or not it has been to the front since another page wrote.
- The rule is one function of the room in the page and the value under the key, so it is provable in vitest with no browser and visible in `bun run qa:tabs` with four.
- No new stored shape, no version bump: a room stored before this change is read and written by a page after it.

**Non-Goals:**
- Merging inside a slot, or any conflict resolution between two pages holding the same editor.
- A write path that does not start from a change in the page: no `storage` event listener, no polling, no `BroadcastChannel`.
- Any change to when a page reads the key back, which stays "A page freshens when the person comes back to it".

## Decisions

**D1. The page that owns the slots writes them.** `/kickoff` renders all four editors, so every slot in its room is one it is showing and can serialise; writing the whole room is both correct and the cheapest thing it can do — one `serialize`, no read. A page holding one editor owns one slot and carries the other three only as a copy of what it read; its write reads the key, puts its own slot into the room stored there and leaves everything else alone. So the merge follows ownership rather than the route: `persist` takes the surface a page owns as an option, and a page that names none writes whole. The alternative — merging on every page, the room included — would make the room's write four reads-modify-writes for no gain and would leave no page able to store a launch as a whole, which is what loading the sample does.

**D2. Merge fields, chosen by who can know them.** `launch`, `layout` and `focused` are the room's, not one editor's: a page holding one editor never lays out a grid, never names a focused pane, and takes the launch from whatever it read. All three are kept as stored. The three slots it does not hold are kept as stored for the same reason. `revision` is the count of changes to the room, so a merge sets it to the stored revision plus one — the page's own count is a count of its own changes and would move the stored number backwards as often as forwards.

**D3. The records a page produced are the ones it appended after its last read or write.** The mark already answers "what did this page last read or write"; it now carries three things — the exact stored value, the `edits` array the page's room held at that moment, and its own slot (D5). The records a page has produced since are the ones in its current array that are not in the marked one, by object identity: `reduce`'s `edit` case appends to the array it was handed, so every record the page has stored is the same object it stored, and every record that arrived later is a new one. `hydrate` replaces the array wholesale with records `deserialize` has just built, and the freshening path re-marks it in the same breath, so a page that has just read the key has produced nothing and appends nothing. Counting instead — "the array was 3 long when I last wrote, so anything past index 3 is mine" — reads the same until `MAX_EDITS` truncates the front, after which the count names the wrong records; identity keeps working because the truncation drops records from the array the filter runs over. The appended records go on the end of the stored ones and the result is cut to `MAX_EDITS`, as `reduce` cuts it.

**D4. A key with no room in it is read against the mark, exactly as freshening reads it.** Two cases wear the same face — the key holds nothing:
- The page has read or written nothing there (`mark.value === null`). Then the room in the page is the only one there is: the person has just pressed "Load the sample launch" on an editor's page, which fills all four slots by design. The page writes it whole, and the key exists from then on.
- The page last read or wrote a room (`mark.value !== null`). Then another page pressed "Start over" while this one was away. The page writes nothing: merging into an absent room, or writing whole the room it holds, would both put back the launch the person has just cleared. It changes nothing on its own screen either — the change that started this write did land in the page, so the call that made it stands with its `ok`, and taking that document away at write time would empty a page under a person or an agent still working in it. The page empties on its next return instead, where the mark still names the value it read and the freshening rule reads a key holding nothing.

A stored value that cannot be read — another version, or not JSON — is "no room" too, and takes the same two branches.

**D5. A page writes only when it has something of its own to write.** With the merge in place, a focus change, a layout change or a freshening on a page holding one editor would otherwise store the room it just read with the revision moved by one and nothing else different, which makes every other page's mark stale and re-opens their editors for nothing. So the write is skipped when the page has produced no records and its own slot is deep-equal (`sameSlot`, the comparison `reduce` already uses for `touch`) to the slot the mark carries — the one the page held when it last read the key or wrote to it, refreshed on every read and every write beside the value and the records. The stored slot is the wrong thing to measure against: a page that only changed focus would find the slot another page has written since different from its own copy and put that copy back, which is a write of somebody else's work dressed as a write of its own. A page whose own slot is `undefined` — nothing serialised yet — never replaces the stored one either: it has nothing to say about that editor.

**D6. Two writes in one debounce window each move the revision by one.** The write is a read-merge-write at the moment the timer fires, not at the moment of the change, so two pages whose timers fall inside the same half-second window still run one after the other: the second reads what the first stored, appends to it, and sets the revision one past what it read. Two writes therefore move the stored revision by two and neither loses the other's slot or records. The read and the write are two calls rather than one atomic exchange, and `localStorage` offers no compare-and-set; see Risks.

**D7. The emptied page does not write itself away.** A page emptied by the freshening rule — the key it read has been cleared — has made a change like any other, so the debounce schedules a write, which finds the room empty and would remove the key, by then possibly a launch another page has just started. An empty room therefore removes only a key the page has something under (`mark.value !== null`), which the read that emptied it has just set to null. The final flush that runs when the page comes off the screen still stores what was waiting, and changes nothing in the page (D8): there is nobody left to show a room to.

**D8. A merge write leaves the page holding the room it wrote.** The mark names the value under the key as this page's own, so a page that stored a merged room while going on holding its own copy of the launch, the layout, the focus and the other three slots would never freshen again: every return reads the value it wrote itself and stops there. The write therefore ends in the page as well as in the key. The merged room goes back into the store through an action of its own, and only then is the written value marked; what lands is everything the page cannot know better — the stored launch, layout and focused pane, the three slots it left alone, and the stored records with its own appended — while its own slot is the one it has just written, so the editor showing it is already right. The action does not move `generation`: the editors are keyed on it, and opening the editor a person may be typing in belongs to a room another tab wrote, not to one this page produced. A page on its way off the screen writes and takes nothing back: there is nobody left to show it to.

**D9. A change still waiting on the write timer is stored before the page reads the key back.** The two halves of the store share a mark but not a clock: a change made a moment before the person switches away is still in `persist`'s timer when `freshenOnReturn` fires. Taking the stored room first would replace the room that holds that change — the record with it — with one that never had it, and the write that follows would then find nothing of its own to store (D5), so the change would be gone with no trace anywhere. The freshening path therefore runs the pending write before it reads: the merge stores the change and its record, and the value read a moment later already holds them, which is also why that read usually finds the mark's own value and stops there. `persist` hands back a flush beside its detach, and the provider gives that flush to `freshenOnReturn`; a page with nothing waiting flushes nothing.

## Tools

The change registers, renames and withholds no tools; every page goes on offering exactly what it offered.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

`kickoff:v1`, version 1 — unchanged, key and shape both. The stored room is the same object it was: `version`, `launch`, `layout`, `focused`, `surfaces`, `edits` (at most `MAX_EDITS` = 200) and `revision`. What changes is which of those fields a page holding one editor is allowed to write.

## Third-party packages

None added, none upgraded. The editors behind the slots are unchanged: `@tiptap/react` 3.30.5 (MIT), `@excalidraw/excalidraw` 0.18.1 (MIT), `@measured/puck` 0.20.2 (MIT), `react-big-calendar` 1.20.0 (MIT), with `react-grid-layout` 2.2.4 (MIT) on the room's own page.

## Risks / Trade-offs

- [Two pages reading and writing the key in the same instant: the second `getItem` can land before the first `setItem`, and the later write then stores a room without the earlier one's slot] → the read, the merge and the write are one synchronous callback, but between the read and the write it filters the record log, stringifies two slots to compare them and serialises the merged room, which is milliseconds rather than microseconds once a slot is a large scene; two pages whose writes fall inside that window lose one of the two slots. Each page's own half-second timer, and writes driven by a person or an agent taking turns, keep the overlap rare, and what is lost is one slot one write behind — the launch, the records and the other slots are the merged ones either way. `localStorage` has no compare-and-set to close it, and the fallback — a `storage` event listener that re-reads and retries — is a second write path this change deliberately does not open.
- [A page holding one editor no longer stores the layout or the focused pane] → neither is its to store: it draws no grid and names no focused pane. The room writes both.
- [Two pages holding the same editor still overwrite each other's slot] → out of scope by D1; the slot is the unit of ownership, and a document merge belongs to the editor, not to the store.
- [The stored revision now counts writes to the key rather than changes in one page, so a page's own revision and the stored one drift apart] → they already did: the freshening requirement is written on exactly that fact, and a page takes the stored revision when it comes back.
- [A page that never comes to the front goes on showing three stale slots while writing a correct one] → intended and unchanged: the freshening path is what shows the other three, and the fix is about what is stored, not about what is drawn.

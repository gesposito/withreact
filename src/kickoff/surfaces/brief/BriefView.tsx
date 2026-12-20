"use client";

// The Brief pane's editor: Tiptap 3 with the StarterKit, headings 1 to 3, and
// nothing that renders on the server. The chunk lands after the room's first
// paint; when it does, the adapter goes on the pane's handle and the tools that
// have been registered since the room mounted start answering with the live
// document instead of NOT_READY.
import { useEffect, useMemo, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRoomSelector, useRoomStore } from "@/kickoff/lib/store";
import type { RoomState } from "@/kickoff/lib/room";
import { useSurfaceChanged, type SurfaceProps } from "@/kickoff/lib/surface";
import { briefSlotOf, createBriefAdapter, createSignOffStore } from "./adapter";
import { AgentMark } from "./mark";
import { SignOffForm } from "./SignOffForm";

const selectHydrated = (state: RoomState): boolean => state.hydrated;

export default function BriefView({ handle }: SurfaceProps) {
  const store = useRoomStore();
  const hydrated = useRoomSelector(selectHydrated);
  const changed = useSurfaceChanged(handle);
  // The pane's sign-off lives beside the document rather than in it, and beside
  // React rather than in a render, so a tool reads the one the person left.
  const [signOff] = useState(createSignOffStore);

  const editor = useEditor({
    // Headings 1 to 3, the levels the brief's markdown step reads and writes.
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      AgentMark,
    ],
    // Next renders this route on the server; the editor may only exist in the browser.
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    // Named apart from the pane, which carries the surface's own label.
    editorProps: {
      attributes: { class: "bf-doc", "aria-label": "Brief document" },
    },
  });

  const adapter = useMemo(
    () =>
      editor === null
        ? null
        : createBriefAdapter(editor, { signedOff: signOff.get }),
    [editor, signOff],
  );

  // Every change in the editor, whoever made it, puts the pane's slot in the room.
  useEffect(() => {
    if (editor === null) return;
    editor.on("update", changed);
    return () => {
      editor.off("update", changed);
    };
  }, [editor, changed]);

  // The pane takes what the room stored for it — once the room has read its key
  // and the editor exists to take it — and only then reports itself ready, so a
  // call that lands in between is refused rather than answered from a blank
  // document.
  useEffect(() => {
    if (adapter === null || !hydrated) return;
    const slot = briefSlotOf(store.getState().surfaces.brief);
    signOff.set(slot.signedOff);
    if (slot.doc !== null) adapter.load(slot.doc);
    const uninstall = handle.ready(adapter);
    return () => {
      uninstall();
      adapter.dispose();
    };
  }, [adapter, handle, hydrated, signOff, store]);

  return (
    <div className="bf">
      <EditorContent editor={editor} className="bf-editor" />
      <SignOffForm handle={handle} signOff={signOff} />
    </div>
  );
}

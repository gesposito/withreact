// The mark a caller leaves on the text it changed. A brief has no addressable
// element ids — a paragraph is a position, not a shape with a name — so the
// pane marks the range a call touched at the moment it touches it, and takes
// the mark off again a moment later. The decoration rides the editor's own
// transactions, so the person can keep typing under it and it follows the text.
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** The class the pane paints on the text a call changed. */
export const AGENT_MARK_CLASS = "bf-touched";

export const agentMarkKey = new PluginKey<DecorationSet>("briefAgentMark");

/** What a transaction carries to mark a range, or to take every mark off. */
export type AgentMarkMeta = { from: number; to: number } | "clear";

export const AgentMark = Extension.create({
  name: "briefAgentMark",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: agentMarkKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(agentMarkKey) as AgentMarkMeta | undefined;
            if (meta === "clear") return DecorationSet.empty;
            const mapped = set.map(tr.mapping, tr.doc);
            if (meta === undefined || meta.to <= meta.from) return mapped;
            return mapped.add(tr.doc, [
              Decoration.inline(meta.from, meta.to, {
                class: AGENT_MARK_CLASS,
              }),
            ]);
          },
        },
        props: {
          decorations: (state) =>
            agentMarkKey.getState(state) ?? DecorationSet.empty,
        },
      }),
    ];
  },
});

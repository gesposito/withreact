// Small formatters shared by the site's chrome.

/** Splits `review.approve` into the muted namespace (`review.`) and the method drawn in ink. */
export function splitToolName(name: string): {
  namespace: string;
  method: string;
} {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return { namespace: "", method: name };
  return { namespace: name.slice(0, dot + 1), method: name.slice(dot + 1) };
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** `14:02:22` */
export function clock(epochMs: number): string {
  const d = new Date(epochMs);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** `18 ms`, `4.1 s`, `1:05` */
export function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** `04:32` for a countdown. */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** Shortens a text for a table cell. */
export function ellipsis(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

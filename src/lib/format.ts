// Small formatters shared by the site's chrome.

/** Splits `review.approve` into the muted namespace (`review.`) and the method drawn in ink. */
export function splitToolName(name: string): { namespace: string; method: string } {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return { namespace: "", method: name };
  return { namespace: name.slice(0, dot + 1), method: name.slice(dot + 1) };
}

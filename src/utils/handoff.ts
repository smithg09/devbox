/**
 * Passes what was pasted on the dashboard to the tool it opens.
 * It lives in memory only, so nothing pasted is saved or put in a URL.
 */
let pending: { path: string; text: string } | null = null;

export function handOff(path: string, text: string) {
  pending = { path, text };
}

/** The pasted text if it was meant for this tool. Use it for a tool's first value. */
export function receive(path: string): string | undefined {
  if (pending?.path !== path) return undefined;
  const { text } = pending;
  // Kept for a moment, because a tool can be set up twice while its code loads.
  setTimeout(() => {
    if (pending?.path === path && pending.text === text) pending = null;
  }, 1500);
  return text;
}

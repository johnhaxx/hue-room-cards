export const FALLBACK_COLORS = ['#8b8c98', '#484b62'];

/** Normalize a display name for case-insensitive group matching. */
export function normalize(text) {
  return String(text ?? '').trim().normalize('NFC').toLowerCase();
}

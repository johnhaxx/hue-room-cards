export const FALLBACK_COLORS = ['#8b8c98', '#484b62'];

/** "Living Room - Tokyo!" -> "living_room_tokyo" */
export function normalize(text) {
  return String(text ?? '').trim().normalize('NFC').toLowerCase();
}

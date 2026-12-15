export const FALLBACK_COLORS = ['#8b8c98', '#484b62'];

/** Normalize a display name for case-insensitive group matching. */
export function normalize(text) {
  return String(text ?? '').trim().normalize('NFC').toLowerCase();
}

/** HA provides RGB for color and color-temperature lights. Ignore stale or
 * malformed attributes, especially those retained by off/unavailable lights. */
function liveRgb(light) {
  if (light?.state !== 'on') return null;
  const { rgb_color: rgb, color_mode: mode } = light.attributes ?? {};
  if (['onoff', 'brightness', 'unknown'].includes(mode)) return null;
  if (!Array.isArray(rgb) || rgb.length !== 3) return null;
  const values = Array.from(rgb);
  return values.every(value => Number.isFinite(value) && value >= 0 && value <= 255)
    ? values.map(Math.round) : null;
}

const key = ([r, g, b]) => r * 65536 + g * 256 + b;
const hex = rgb => '#' + key(rgb).toString(16).padStart(6, '0');
const distance = (a, b) => a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0);

/** Derive a stable two-color palette from lit group members, not a zone's
 * saved scene. Two farthest-point passes keep work linear in member count.
 * Sort the endpoints so a membership reorder cannot flip the gradient. */
export function liveLightColors(states, entity) {
  const group = states?.[entity];
  if (group?.state !== 'on') return null;
  const members = group.attributes?.entity_id;
  const colors = [];
  if (Array.isArray(members)) {
    for (const id of new Set(members)) {
      if (typeof id !== 'string' || !id.startsWith('light.') || id === entity) continue;
      const color = liveRgb(states[id]);
      if (color) colors.push(color);
    }
  }
  if (!colors.length) {
    const color = liveRgb(group);
    return color ? [hex(color), hex(color)] : null;
  }
  // Deterministic seed and tie breaking; no dependence on member order.
  const first = colors.reduce((a, b) => key(a) < key(b) ? a : b);
  const farthest = from => colors.reduce((a, b) => {
    const da = distance(from, a), db = distance(from, b);
    return db > da || (db === da && key(b) < key(a)) ? b : a;
  });
  const a = farthest(first), b = farthest(a);
  return [hex(a), hex(b)].sort();
}

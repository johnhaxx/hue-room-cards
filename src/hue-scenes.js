import { normalize, FALLBACK_COLORS, liveLightColors } from './hue-colors.js';

const ISO_TIMESTAMP = /^\d{4}-\d\d-\d\dT/;
const domainCache = new WeakMap();
const groupCache = new WeakMap();

function idsInDomain(states, domain) {
  let domains = domainCache.get(states);
  if (!domains) domainCache.set(states, (domains = new Map()));
  if (!domains.has(domain)) {
    domains.set(domain, Object.keys(states).filter(id => id.startsWith(domain + '.')));
  }
  return domains.get(domain);
}

// Index once per HA state snapshot rather than scanning every scene per card.
function groupIndex(states) {
  if (!groupCache.has(states)) {
    const index = { lights: new Map(), scenes: new Map() };
    for (const [domain, target, attribute] of [
      ['light', index.lights, 'friendly_name'], ['scene', index.scenes, 'group_name'],
    ]) {
      for (const id of idsInDomain(states, domain)) {
        const key = normalize(states[id]?.attributes?.[attribute]);
        if (!key) continue;
        if (!target.has(key)) target.set(key, []);
        target.get(key).push(id);
      }
    }
    groupCache.set(states, index);
  }
  return groupCache.get(states);
}

function configEntries(entry, devices) {
  const device = devices?.[entry?.device_id];
  const values = [
    entry?.config_entry_id,
    device?.config_entry_id,
    ...(Array.isArray(entry?.config_entries) ? entry.config_entries : []),
    ...(Array.isArray(device?.config_entries) ? device.config_entries : []),
    ...Object.keys(device?.config_entries_subentries ?? {}),
  ];
  return values.filter(id => typeof id === 'string' && id.length);
}

function sameIntegration(entities, devices, first, second) {
  const a = configEntries(entities?.[first], devices);
  const b = configEntries(entities?.[second], devices);
  return !a.length || !b.length || a.some(id => b.includes(id));
}

const attributesOf = (states, id) => states?.[id]?.attributes ?? {};
const isHueGroup = (states, id) => attributesOf(states, id).is_hue_group === true;
// A missing type (older HA or non-Hue metadata) is compatible with anything.
const typesCompatible = (a, b) => !a || !b || a === b;

/**
 * Explicit scene IDs override Hue group matching.
 *
 * HA's Hue integration marks room and zone lights with is_hue_group and
 * hue_type, and scenes with group_type. When the configured light is such a
 * group, bulbs that merely share the room's name, and zones that share a
 * room's name, are not treated as conflicting rooms.
 */
export function sceneIdsForRoom(states, lightId, config = {}, entities = {}, devices = {}) {
  if (config.scene_discovery === 'off') return [];
  if (config.scene_discovery === 'manual') return (config.scenes ?? []).filter(id => states[id]);
  if (config.scene_discovery !== 'auto' && Array.isArray(config.scenes)) return config.scenes.filter(id => states[id]);
  const room = normalize(config.hue_group ?? states[lightId]?.attributes?.friendly_name);
  if (!room) return [];
  const index = groupIndex(states);
  const candidates = index.scenes.get(room) ?? [];
  const ownPlatform = entities?.[lightId]?.platform;
  if (config.hue_group && ownPlatform && ownPlatform !== 'hue') {
    return hueGroupScenes(states, candidates, entities, devices);
  }
  const ownType = isHueGroup(states, lightId) ? attributesOf(states, lightId).hue_type : undefined;
  const roomLights = (index.lights.get(room) ?? []).filter(id =>
    sameIntegration(entities, devices, lightId, id) &&
    (!isHueGroup(states, lightId) ||
      (isHueGroup(states, id) && typesCompatible(ownType, attributesOf(states, id).hue_type))));
  // Do not combine two indistinguishable rooms when bridge metadata is missing.
  if (roomLights.some(id => id !== lightId)) return [];
  return candidates.filter(id =>
    sameIntegration(entities, devices, lightId, id) &&
    (!entities?.[id]?.platform || entities?.[id]?.platform === 'hue') &&
    typesCompatible(ownType, attributesOf(states, id).group_type));
}

/**
 * An explicit hue_group on a light that is not a Hue entity (for example a
 * light group helper). The light cannot identify the bridge, so the scenes
 * must: all from one bridge and one group type, otherwise nothing is shown.
 */
function hueGroupScenes(states, candidates, entities, devices) {
  const scenes = candidates.filter(id => !entities?.[id]?.platform || entities[id].platform === 'hue');
  if (!scenes.length) return [];
  if (scenes.length > 1) {
    // An unknown first entry must not hide conflicts among the other bridges.
    const entries = scenes.map(id => configEntries(entities?.[id], devices));
    if (!entries[0].some(key => entries.every(ids => ids.includes(key)))) return [];
  }
  const types = new Set(scenes.map(id => attributesOf(states, id).group_type).filter(Boolean));
  return types.size > 1 ? [] : scenes;
}

export function roomLightForScene(states, sceneId, entities = {}, devices = {}) {
  const group = normalize(states[sceneId]?.attributes?.group_name);
  if (!group) return null;
  const sceneType = attributesOf(states, sceneId).group_type;
  let matches = (groupIndex(states).lights.get(group) ?? []).filter(id =>
    sameIntegration(entities, devices, sceneId, id));
  const groups = matches.filter(id => isHueGroup(states, id));
  if (groups.length) matches = groups.filter(id => typesCompatible(sceneType, attributesOf(states, id).hue_type));
  return matches.length === 1 ? matches[0] : null;
}

function activationTime(state) {
  const value = state?.state;
  return typeof value === 'string' && ISO_TIMESTAMP.test(value) ? Date.parse(value) || 0 : 0;
}

export function rankByActivation(states, sceneIds) {
  return sceneIds.map(id => ({ id, time: activationTime(states[id]) }))
    .filter(scene => scene.time > 0)
    .sort((a, b) => b.time - a.time)
    .map(scene => scene.id);
}

export function chooseShortcuts(sceneIds, recentIds, limit = 3) {
  return [...new Set([...recentIds, ...sceneIds])].slice(0, limit);
}

export function sceneDisplayName(states, sceneId, roomName) {
  const attributes = states?.[sceneId]?.attributes ?? {};
  const full = String(attributes.friendly_name ?? '').trim();
  const prefix = String(roomName ?? '').trim();
  let label = full;
  while (prefix && label.toLowerCase().startsWith(prefix.toLowerCase() + ' ')) {
    label = label.slice(prefix.length).trim();
  }
  return String(attributes.name ?? '').trim() || label || full ||
    sceneId.replace(/^scene\./, '').replace(/_/g, ' ');
}

const paletteProviderCache = new WeakMap();

function discoveredProviders(states) {
  if (!states || typeof states !== 'object') return [];
  if (!paletteProviderCache.has(states)) {
    const providers = Object.entries(states)
      .filter(([id, state]) => id.startsWith('sensor.') &&
        state?.attributes?.palette_provider === 'hue_scene_palette_companion' &&
        state.attributes.palette_schema === 1)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, state]) => state);
    paletteProviderCache.set(states, providers);
  }
  return paletteProviderCache.get(states);
}

function availablePalette(provider, sceneId) {
  if (!provider || ['unavailable', 'unknown'].includes(provider.state)) return undefined;
  return provider.attributes?.palettes?.[sceneId];
}

export function sceneColors(states, sceneId, config = {}) {
  if (config.scene_colors === 'neutral') return FALLBACK_COLORS;
  const providers = config.palette_entity
    ? [states?.[config.palette_entity]]
    : discoveredProviders(states);
  const candidates = [
    [config.color_from, config.color_to],
    config.scene_palettes?.[sceneId],
    states?.[sceneId]?.attributes?.palette_colors,
    ...providers.map(provider => availablePalette(provider, sceneId)),
  ];
  return candidates.find(value => Array.isArray(value) && value.length === 2 &&
    value.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))) ?? FALLBACK_COLORS;
}

export function scenePlayback(states, sceneId) {
  for (const provider of discoveredProviders(states)) {
    if (['unavailable', 'unknown'].includes(provider.state) || provider.attributes.playback_schema !== 1) continue;
    const value = provider.attributes.scene_playback?.[sceneId];
    if (value && typeof value.dynamic === 'boolean') {
      return { dynamic: value.dynamic, autoDynamic: value.auto_dynamic === true,
        active: ['inactive', 'static', 'dynamic_palette'].includes(value.active) ? value.active : 'unknown',
        companion: true, effects: Array.isArray(value.effects) ? value.effects.filter(effect => typeof effect === 'string' && /^[a-z][a-z0-9_]{0,39}$/.test(effect) && !['unknown','no_effect'].includes(effect)) : [] };
    }
  }
  return { dynamic: states?.[sceneId]?.attributes?.is_dynamic === true,
    active: 'unknown', companion: false, effects: [] };
}

/** With the companion, the scene the bridge reports as active; otherwise null. */
export function activeSceneId(states, sceneIds) {
  const active = sceneIds.filter(id => {
    const info = scenePlayback(states, id);
    return info.companion && (info.active === 'static' || info.active === 'dynamic_palette');
  });
  if (active.length <= 1) return active[0] ?? null;
  return rankByActivation(states, active)[0] ?? active[0];
}

/** Prefer a confirmed room scene, then current light colors, even if a
 * historical scene was dynamic. Only use an old palette when no live RGB
 * is available and the last scene's playback status is unknown. */
export function roomBackgroundColors(states, entity, sceneIds, config = {}, recentIds) {
  const active = activeSceneId(states, sceneIds);
  if (config.scene_colors === 'neutral') {
    return active || (recentIds ?? rankByActivation(states, sceneIds)).length ? FALLBACK_COLORS : null;
  }
  if (active) {
    const colors = sceneColors(states, active, config);
    if (colors !== FALLBACK_COLORS) return colors;
  }
  const live = liveLightColors(states, entity);
  if (live) return live;
  if (active) return FALLBACK_COLORS;
  const recent = (recentIds ?? rankByActivation(states, sceneIds))[0];
  if (recent && scenePlayback(states, recent).active === 'unknown') {
    return sceneColors(states, recent, config);
  }
  return null;
}

/** A requested playback mode that cannot be honored without guessing. */
export class PlaybackUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlaybackUnavailableError';
  }
}

/** Never alter a saved Hue scene's autoplay preference. */
export function recallScene(hass, sceneId, mode = 'follow') {
  const info = scenePlayback(hass.states, sceneId);
  if (mode === 'follow' || !info.dynamic) {
    return hass.callService('scene', 'turn_on', { entity_id: sceneId });
  }
  if (info.companion && hass.services?.hue_scene_palette_companion?.recall_scene) {
    return hass.callService('hue_scene_palette_companion', 'recall_scene', { entity_id: sceneId, mode });
  }
  if (mode === 'dynamic' && hass.services?.hue?.activate_scene) {
    return hass.callService('hue', 'activate_scene', { entity_id: sceneId, dynamic: true });
  }
  return Promise.reject(new PlaybackUnavailableError(mode === 'static'
    ? 'Recalling this dynamic scene as static requires the Hue Scene Palette companion.'
    : 'Dynamic playback for this scene is not available. Install the Hue Scene Palette companion or update the Hue integration.'));
}

import { normalize, FALLBACK_COLORS } from './hue-colors.js';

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

/** Explicit scene IDs override Hue group matching. */
export function sceneIdsForRoom(states, lightId, config = {}, entities = {}, devices = {}) {
  if (config.scene_discovery === 'off') return [];
  if (config.scene_discovery === 'manual') return (config.scenes ?? []).filter(id => states[id]);
  if (config.scene_discovery !== 'auto' && Array.isArray(config.scenes)) return config.scenes.filter(id => states[id]);
  const room = normalize(config.hue_group ?? states[lightId]?.attributes?.friendly_name);
  if (!room) return [];
  const index = groupIndex(states);
  const roomLights = (index.lights.get(room) ?? []).filter(id =>
    sameIntegration(entities, devices, lightId, id));
  // Do not combine two indistinguishable rooms when bridge metadata is missing.
  if (roomLights.some(id => id !== lightId)) return [];
  return (index.scenes.get(room) ?? []).filter(id =>
    sameIntegration(entities, devices, lightId, id) &&
    (!entities?.[id]?.platform || entities?.[id]?.platform === 'hue'));
}

export function roomLightForScene(states, sceneId, entities = {}, devices = {}) {
  const group = normalize(states[sceneId]?.attributes?.group_name);
  if (!group) return null;
  const matches = (groupIndex(states).lights.get(group) ?? []).filter(id =>
    sameIntegration(entities, devices, sceneId, id));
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
    sceneId.replace(/^scene\./, '').replaceAll('_', ' ');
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

/** Never alter a saved Hue scene's autoplay preference. */
export function recallScene(hass, sceneId, mode = 'follow') {
  const info = scenePlayback(hass.states, sceneId);
  if (mode === 'follow' || (!info.dynamic && mode === 'dynamic')) {
    return hass.callService('scene', 'turn_on', { entity_id: sceneId });
  }
  if (info.companion && hass.services?.hue_scene_palette_companion?.recall_scene) {
    return hass.callService('hue_scene_palette_companion', 'recall_scene', { entity_id: sceneId, mode });
  }
  if (mode === 'dynamic' && hass.services?.hue?.activate_scene) {
    return hass.callService('hue', 'activate_scene', { entity_id: sceneId, dynamic: true });
  }
  if (!info.dynamic) return hass.callService('scene', 'turn_on', { entity_id: sceneId });
  return Promise.reject(new Error('Explicit playback mode requires the Hue Scene Palette companion'));
}

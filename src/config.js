const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;

export function requireEntity(id, domain) {
  if (typeof id !== 'string' || !ENTITY_ID.test(id) || (domain && !id.startsWith(domain + '.'))) {
    throw new Error('Expected a valid ' + (domain || 'Home Assistant') + ' entity ID');
  }
  return id;
}

function entityList(value, key, domain) {
  if (!Array.isArray(value)) throw new Error(key + ' must be an array');
  return [...new Set(value.map(id => requireEntity(id, domain)))];
}

// Free-text options. YAML turns `path: 2` or `name: 2024` into numbers, so
// finite numbers are accepted as text; other types are configuration errors.
const TEXT_KEYS = ['name', 'icon', 'path', 'dashboard', 'hue_group', 'area', 'color_from', 'color_to'];

function textOption(value, key) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  throw new Error(key + ' must be text');
}

function scenePalettes(value) {
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('scene_palettes must map scene entity IDs to two colors');
  }
  for (const [id, colors] of Object.entries(value)) {
    requireEntity(id, 'scene');
    // Individual colors are validated where they are used, falling back to neutral.
    if (!Array.isArray(colors)) throw new Error('scene_palettes.' + id + ' must be a list of two colors');
  }
  return value;
}

export function normalizeConfig(config, kind) {
  if (!config || typeof config !== 'object') throw new Error('Card configuration is required');
  const result = { ...config };
  // Native editors may return empty strings or null when an optional field is cleared.
  for (const key of ['room', 'palette_entity', 'temperature_entity', 'humidity_entity',
    'media_player', 'environment_mode', 'area', 'hue_group', 'dashboard', 'path',
    'name', 'icon', 'color_from', 'color_to', 'scene_discovery', 'scene_colors', 'activation_mode']) {
    if (result[key] == null || result[key] === '') delete result[key];
  }
  for (const key of TEXT_KEYS) {
    if (result[key] !== undefined) result[key] = textOption(result[key], key);
  }
  if (result.scene_palettes == null) delete result.scene_palettes;
  else result.scene_palettes = scenePalettes(result.scene_palettes);
  requireEntity(result[kind === 'grid' ? 'room' : 'entity'], kind === 'scene' ? 'scene' : 'light');
  if (kind === 'scene' && result.room !== undefined) requireEntity(result.room, 'light');
  if (result.palette_entity !== undefined) requireEntity(result.palette_entity);
  if (result.scene_discovery !== undefined && !['auto', 'manual', 'off'].includes(result.scene_discovery)) throw new Error('Invalid scene_discovery');
  if (result.scenes != null) result.scenes = entityList(result.scenes, 'scenes', 'scene');
  else delete result.scenes;
  result.activation_mode ??= 'follow';
  if (!['follow', 'dynamic', 'static'].includes(result.activation_mode)) throw new Error('Invalid activation_mode');
  result.scene_colors ??= 'auto';
  if (!['auto', 'neutral'].includes(result.scene_colors)) throw new Error('Invalid scene_colors');
  if (kind === 'room') {
    result.environment_mode ??= result.detail ? 'auto' : 'off';
    if (!['auto', 'manual', 'off'].includes(result.environment_mode)) throw new Error('Invalid environment_mode');
    for (const kind of ['temperature', 'humidity']) {
      if (result[kind + '_entity'] !== undefined) requireEntity(result[kind + '_entity'], 'sensor');
    }
    result.environment = entityList(result.environment ?? [], 'environment');
    result.additional_power_entities = entityList(result.additional_power_entities ?? [], 'additional_power_entities', 'light');
    if (result.media_player !== undefined) requireEntity(result.media_player, 'media_player');
    // A cleared optional slider uses the original full-strength background.
    if (result.background_opacity === '') delete result.background_opacity;
    result.background_opacity ??= 100;
    if (!Number.isInteger(result.background_opacity) || result.background_opacity < 0 || result.background_opacity > 100) {
      throw new Error('background_opacity must be an integer between 0 and 100');
    }
    // Both opacity settings default to fully opaque.
    if (result.scene_color_opacity === '') delete result.scene_color_opacity;
    result.scene_color_opacity ??= 100;
    if (!Number.isInteger(result.scene_color_opacity) || result.scene_color_opacity < 0 || result.scene_color_opacity > 100) {
      throw new Error('scene_color_opacity must be an integer between 0 and 100');
    }
    if (result.compact_mode === '') delete result.compact_mode;
    result.compact_mode ??= false;
    if (typeof result.compact_mode !== 'boolean') throw new Error('compact_mode must be a boolean');
    if (result.glass_effect === '') delete result.glass_effect;
    result.glass_effect ??= false;
    if (typeof result.glass_effect !== 'boolean') throw new Error('glass_effect must be a boolean');
    result.shortcuts ??= 3;
    if (!Number.isInteger(result.shortcuts) || result.shortcuts < 0 || result.shortcuts > 6) {
      throw new Error('shortcuts must be an integer between 0 and 6');
    }
  }
  if (kind === 'grid') {
    result.columns ??= 3;
    if (!Number.isInteger(result.columns) || result.columns < 1 || result.columns > 8) {
      throw new Error('columns must be an integer between 1 and 8');
    }
  }
  return result;
}

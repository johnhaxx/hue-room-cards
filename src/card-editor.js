import { normalize } from './hue-colors.js';

const entity = (name, domain, required = false, multiple = false) => ({
  name, required, selector: { entity: { ...(domain ? { domain } : {}), ...(multiple ? { multiple: true } : {}) } },
});
const text = name => ({ name, selector: { text: {} } });
const toggle = (name, defaultValue = false) => ({
  name, default: defaultValue, selector: { boolean: {} },
});
const number = (name, min, max, defaultValue) => ({
  name, default: defaultValue, selector: { number: { min, max, step: 1, mode: 'box' } },
});
const select = (name, options, defaultValue) => ({
  name, ...(defaultValue !== undefined ? { default: defaultValue } : {}),
  selector: { select: { mode: 'dropdown', options: options.map(([value, label]) => ({ value, label })) } },
});
const section = (name, title, schema) => ({
  name, title, type: 'expandable', flatten: true, schema,
});

const labels = {
  entity: 'Entity', room: 'Room light group', name: 'Display name', icon: 'Icon',
  detail: 'Detail layout', tablet_layout: 'Compact tablet layout', compact_mode: 'Compact mode',
  background_opacity: 'Background opacity',
  scene_color_opacity: 'Scene color opacity',
  glass_effect: 'Glass effect',
  shortcuts: 'Recent scene shortcuts', hue_group: 'Hue group name override',
  scene_discovery: 'Scene discovery mode', scenes: 'Explicit scene entities', additional_power_entities: 'Additional lights for power control',
  media_player: 'Speaker or media player', path: 'Navigation path', dashboard: 'Dashboard URL path',
  environment_mode: 'Environmental readings', area: 'Sensor discovery area',
  temperature_entity: 'Temperature sensor', humidity_entity: 'Humidity sensor',
  environment: 'Preferred environmental sensors',
  show_temperature: 'Show temperature', show_humidity: 'Show humidity',
  scene_colors: 'Scene colors', palette_entity: 'Palette provider entity',
  activation_mode: 'Scene activation preference', show_playback: 'Show dynamic playback control',
  columns: 'Visible columns', color_from: 'Gradient start (hex)', color_to: 'Gradient end (hex)',
};
const helpers = {
  activation_mode: 'Follow Hue respects saved autoplay. Always static requires the companion for dynamic scenes.',
  show_playback: 'Show play/pause on dynamic scene tiles. Pausing recalls the saved static colors, rather than freezing the current frame.',
  detail: 'Show the simplified room layout without scene shortcuts or navigation.',
  compact_mode: 'Reduce vertical spacing without shrinking controls. Tablet layout takes precedence.',
  background_opacity: 'Opacity of the neutral background. 0% reveals the dashboard. Controls stay visible.',
  scene_color_opacity: 'Opacity when a scene palette is available. Defaults to 100%. Detail cards and neutral colors use Background opacity.',
  glass_effect: 'Adds a subtle frosted surface and shadow, most visible at low background opacity.',
  hue_group: 'Only needed if the Hue group name differs from the light group name.',
  scene_discovery: 'Automatic uses Hue group matching; manual uses the selected scenes only.',
  scenes: 'Select scenes for manual discovery. An empty manual selection shows no scenes.',
  additional_power_entities: 'Included in the room power toggle, not the brightness slider.',
  path: 'Optional view path or full internal dashboard path.',
  dashboard: 'Leave blank to use the current dashboard.',
  environment_mode: 'Automatic discovery uses the room area and standard sensor device classes.',
  area: 'Optional override for automatic sensor discovery.',
  temperature_entity: 'Optional explicit numeric sensor; overrides automatic selection.',
  humidity_entity: 'Optional explicit numeric sensor; overrides automatic selection.',
  environment: 'Optional preferred sensors, identified by their device classes.',
  palette_entity: 'Automatically discovers Hue Scene Palette when installed. Select an entity only to override the provider.',
  color_from: 'Optional six-digit hex color, such as #123456. Set both colors to override the palette.',
  color_to: 'Optional six-digit hex color, such as #abcdef.',
};

// HA's form uses schema defaults for booleans and numbers (as placeholders and slider positions),
// but an unset dropdown is rendered blank. State the default in its helper.
const selectDefaults = {
  scene_discovery: 'Automatic',
  scene_colors: 'Automatic / configured',
  activation_mode: 'Follow Hue preference',
  environment_mode: 'Automatic in detail layout, otherwise Disabled',
};

export function fieldHelper(name) {
  const text = helpers[name];
  const fallback = selectDefaults[name] && 'Default: ' + selectDefaults[name] + '.';
  return [text, fallback].filter(Boolean).join(' ') || undefined;
}

function playbackFields(room = false) {
  return [
    select('activation_mode', [['follow','Follow Hue preference'], ['dynamic','Always dynamic'], ['static','Always static']], 'follow'),
    ...(!room ? [toggle('show_playback', true)] : []),
  ];
}

function sceneFields() {
  return [
    select('scene_discovery', [['auto', 'Automatic'], ['manual', 'Manual'], ['off', 'Disabled']], 'auto'),
    text('hue_group'), entity('scenes', 'scene', false, true),
  ];
}

function paletteFields(single = false) {
  return [
    select('scene_colors', [['auto', 'Automatic / configured'], ['neutral', 'Neutral']], 'auto'),
    entity('palette_entity', undefined),
    ...(single ? [text('color_from'), text('color_to')] : []),
  ];
}

export function cardConfigForm(kind) {
  let schema;
  if (kind === 'room') {
    schema = [
      entity('entity', 'light', true), text('name'), { name: 'icon', selector: { icon: {} } },
      section('layout_options', 'Layout and controls', [
        toggle('detail'), toggle('tablet_layout'), toggle('compact_mode'), number('shortcuts', 0, 6, 3),
        { name: 'background_opacity', default: 100, selector: { number: {
          min: 0, max: 100, step: 1, mode: 'slider', unit_of_measurement: '%',
        } } },
        { name: 'scene_color_opacity', default: 100, selector: { number: {
          min: 0, max: 100, step: 1, mode: 'slider', unit_of_measurement: '%',
        } } },
        toggle('glass_effect'),
        entity('additional_power_entities', 'light', false, true), entity('media_player', 'media_player'),
      ]),
      section('environment_options', 'Temperature and humidity', [
        select('environment_mode', [['auto','Automatic'], ['manual','Manual'], ['off','Disabled']]),
        { name: 'area', selector: { area: {} } },
        entity('temperature_entity', 'sensor'), entity('humidity_entity', 'sensor'),
        entity('environment', 'sensor', false, true),
        toggle('show_temperature', true), toggle('show_humidity', true),
      ]),
      section('scene_options', 'Scene discovery', sceneFields()),
      section('playback_options', 'Scene playback', playbackFields(true)),
      section('palette_options', 'Scene colors', paletteFields()),
      section('navigation_options', 'Navigation', [text('path'), text('dashboard')]),
    ];
  } else if (kind === 'grid') {
    schema = [
      entity('room', 'light', true), number('columns', 1, 8, 3),
      section('scene_options', 'Scene discovery', sceneFields()),
      section('playback_options', 'Scene playback', playbackFields()),
      section('palette_options', 'Scene colors', paletteFields()),
    ];
  } else {
    schema = [
      entity('entity', 'scene', true), text('name'), entity('room', 'light'),
      section('playback_options', 'Scene playback', playbackFields()),
      section('palette_options', 'Scene colors', paletteFields(true)),
    ];
  }
  return {
    schema,
    computeLabel: field => labels[field.name],
    computeHelper: field => fieldHelper(field.name),
  };
}

/** Prefer a Hue light whose name matches a scene group; otherwise use any light. */
export function stubConfig(kind, hass, entities = [], fallback = []) {
  const states = hass?.states ?? {};
  const domain = kind === 'scene' ? 'scene' : 'light';
  const candidates = [...new Set([...(Array.isArray(entities) ? entities : []),
    ...(Array.isArray(fallback) ? fallback : []), ...Object.keys(states)])]
    .filter(id => typeof id === 'string' && id.startsWith(domain + '.'));
  const groups = new Set(Object.entries(states)
    .filter(([id]) => id.startsWith('scene.'))
    .map(([, state]) => normalize(state.attributes?.group_name)).filter(Boolean));
  const preferred = kind === 'scene'
    ? candidates.find(id => states[id]?.attributes?.group_name)
    : candidates.find(id => groups.has(normalize(states[id]?.attributes?.friendly_name)));
  const id = preferred ?? candidates[0] ?? (domain + '.example');
  return kind === 'grid' ? { room: id, columns: 3, scene_discovery: 'auto' }
    : kind === 'room' ? { entity: id, scene_discovery: 'auto', environment_mode: 'off' }
      : { entity: id };
}

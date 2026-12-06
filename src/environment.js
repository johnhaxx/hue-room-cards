const KINDS = ['temperature', 'humidity'];

export function entityArea(hass, id) {
  const entity = hass.entities?.[id];
  return entity?.area_id || hass.devices?.[entity?.device_id]?.area_id || null;
}

function sensorReading(hass, id, kind, explicit = false) {
  const state = hass.states[id];
  if (!state || (!explicit && state.attributes?.device_class !== kind)) return null;
  if (state.state == null || !String(state.state).trim() || !Number.isFinite(Number(state.state))) return null;
  return { id, kind, value: Number(state.state), unit: state.attributes?.unit_of_measurement ?? '' };
}

// HA replaces registry snapshots when registry data changes.
const areaCache = new WeakMap();
function sensorsInArea(hass, area) {
  const entities = hass.entities;
  if (!entities || typeof entities !== 'object') return [];
  let cached = areaCache.get(entities);
  if (!cached || cached.devices !== hass.devices) {
    const areas = new Map();
    for (const [id, entry] of Object.entries(entities)) {
      if (!id.startsWith('sensor.') || entry.hidden_by || entry.disabled_by) continue;
      const areaId = entityArea(hass, id);
      if (!areaId) continue;
      if (!areas.has(areaId)) areas.set(areaId, []);
      areas.get(areaId).push(id);
    }
    for (const ids of areas.values()) ids.sort();
    cached = { devices: hass.devices, areas };
    areaCache.set(entities, cached);
  }
  return cached.areas.get(area) ?? [];
}

/** Explicit sensors take precedence over discovery in a known area. */
export function environmentReadings(hass, config) {
  const mode = config.environment_mode ?? (config.detail ? 'auto' : 'off');
  if (mode === 'off') return [];
  const area = config.area || entityArea(hass, config.entity);
  const discovered = mode === 'auto' && area
    ? sensorsInArea(hass, area)
    : [];
  const candidates = [...new Set([...(config.environment ?? []), ...discovered])];
  return KINDS.filter(kind => config['show_' + kind] !== false)
    .map(kind => {
      const id = config[kind + '_entity'];
      if (id) return sensorReading(hass, id, kind, true);
      return candidates.map(candidate => sensorReading(hass, candidate, kind)).find(Boolean);
    })
    .filter(Boolean);
}

export function formatReading(reading, locale) {
  const digits = reading.kind === 'temperature' ? 1 : 0;
  const value = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(reading.value);
  return value + (reading.unit ? ' ' + reading.unit : '');
}

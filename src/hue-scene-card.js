/**
 * <hue-scene-grid> - every scene of a room, as a grid of tiles.
 * <hue-scene-card> - one scene tile. Tap it to activate the scene.
 *
 * Normally only the grid goes on a dashboard; it creates the tiles itself.
 *
 * hue-scene-grid config:
 *   room      (required) the room's light, e.g. light.example_room
 *   columns   tiles per row; defaults to 3
 *
 * hue-scene-card config:
 *   entity    (required) the scene, e.g. scene.example_room_evening
 *   name      label to show; defaults to the scene's own name
 *   room      the room's light; worked out from the scene if omitted
 *   roomName  set by the grid; only used to shorten labels of scenes that have
 *             no name attribute
 *
 * Active scene status comes from the optional companion when available.
 * Otherwise the check mark is a browser-local selection heuristic.
 */
import { createScrollGrid } from './scroll-grid.js';
import { normalizeConfig } from './config.js';
import { cardConfigForm, stubConfig } from './card-editor.js';
import { roomLightForScene, recallScene, sceneColors, sceneDisplayName, sceneIdsForRoom, scenePlayback } from './hue-scenes.js';
import { reportActivationError } from './notify.js';


const SELECTION_EVENT = 'hue-scene-selection';
// A scene takes a moment to apply. Changes to the light during this time are
// the scene's own doing and must not clear the check mark.
const SELECTION_SETTLE_MS = 2500;

// The selected scene per room, shared by all tiles on the page.
// room light entity id -> { sceneId, time, lightSnapshot }
const selections = new Map();

function setSelection(roomId, sceneId) {
  if (sceneId) selections.set(roomId, { sceneId, time: Date.now(), lightSnapshot: null });
  else selections.delete(roomId);
  window.dispatchEvent(new Event(SELECTION_EVENT)); // every tile redraws its check mark
}

/** The parts of a light's state that change when someone adjusts it by hand. */
function snapshotOf(light) {
  const { brightness, rgb_color, hs_color, color_temp_kelvin } = light.attributes ?? {};
  return JSON.stringify([light.state, brightness, rgb_color ?? hs_color, color_temp_kelvin]);
}

const EFFECT_ICONS = {
  candle: 'mdi:fire', fire: 'mdi:fire', underwater: 'mdi:waves',
  sunbeam: 'mdi:white-balance-sunny', cosmos: 'mdi:star-four-points',
};

const SCENE_HEIGHT = 70;

// Focus rings are drawn inside the tile: the scroller clips anything outside
// its 70px rows. Inline styles cannot express :focus-visible.
const TILE_CSS = `
  hue-scene-card > ha-card:focus-visible {
    outline: 2px solid #fff;
    outline-offset: -5px;
  }
  hue-scene-card > .scene-playback:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 1px;
  }
`;

const TILE_HTML = `
  <style>${TILE_CSS}</style>
  <ha-card role="button" tabindex="0" style="
    position:relative;
    display:flex;
    align-items:flex-end;
    height:${SCENE_HEIGHT}px;
    box-sizing:border-box;
    overflow:hidden;
    border:2px solid transparent;
    border-radius:18px;
    cursor:pointer;
    transition:border-color .18s,box-shadow .18s;
  ">
    <div class="scene-name" style="
      display:flex;
      align-items:center;
      gap:6px;
      padding:10px 12px;
      color:white;
      font-size:14px;
      font-weight:650;
      text-shadow:0 1px 5px #000b;
    ">
      <span></span>
      <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:17px;display:none"></ha-icon>
    </div>
  </ha-card>`;

class HueSceneCard extends HTMLElement {
  static getConfigForm() { return cardConfigForm('scene'); }
  static getStubConfig(hass, entities, fallback) { return stubConfig('scene', hass, entities, fallback); }

  // ---- Home Assistant card API -------------------------------------------------

  setConfig(config) {
    if (!config?.entity) throw new Error('hue-scene-card: "entity" is required');
    this._config = normalizeConfig(config, 'scene');
    this._roomId = this._config.room ?? null; // if null, worked out on the first hass update
    this._build();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    this._roomId = this._config.room ?? roomLightForScene(hass.states, this._config.entity, hass.entities, hass.devices);
    this._clearSelectionIfLightChanged();
    this._update();
  }

  getCardSize() {
    return 2;
  }

  connectedCallback() {
    this._onSelectionChanged = () => this._update();
    window.addEventListener(SELECTION_EVENT, this._onSelectionChanged);
    this._update();
  }

  disconnectedCallback() {
    window.removeEventListener(SELECTION_EVENT, this._onSelectionChanged);
  }

  // ---- rendering -----------------------------------------------------------------

  /** Creates the tile. Runs once per config. */
  _build() {
    this.style.position = 'relative';
    this.style.display = 'block';
    this.innerHTML = TILE_HTML;
    const playback = document.createElement('button');
    playback.type = 'button';
    playback.hidden = true;
    playback.className = 'scene-playback';
    playback.style.cssText = [
      'position:absolute','top:4px','right:4px','width:28px','height:28px','padding:0',
      'border:0','border-radius:50%','background:#00000044','color:white','cursor:pointer',
      'z-index:1',
    ].join(';');
    const playbackIcon = document.createElement('ha-icon');
    playbackIcon.style.setProperty('--mdc-icon-size', '18px');
    playback.append(playbackIcon);
    playback.onclick = event => {
      event.stopPropagation();
      const active = scenePlayback(this._hass?.states, this._config.entity).active;
      this._activate(active === 'dynamic_palette' ? 'static' : 'dynamic');
    };
    this.append(playback);
    const effectBadge = document.createElement('span');
    effectBadge.className = 'scene-effect';
    effectBadge.hidden = true;
    effectBadge.style.cssText = [
      'position:absolute','top:4px','right:4px','width:28px','height:28px',
      'border-radius:50%','background:#00000033','color:#ffffffdd',
      'text-align:center','line-height:28px','pointer-events:none','z-index:1',
    ].join(';');
    const effectIcon = document.createElement('ha-icon');
    effectIcon.style.setProperty('--mdc-icon-size', '16px');
    effectBadge.append(effectIcon);
    effectBadge.setAttribute('aria-hidden', 'true');
    this.append(effectBadge);
    this._els = {
      card: this.querySelector('ha-card'),
      label: this.querySelector('.scene-name span'),
      check: this.querySelector('.scene-name ha-icon'), playback, playbackIcon, effectBadge, effectIcon,
    };
    this._drawn = null;

    const { card } = this._els;
    card.onclick = () => this._activate();
    card.onkeydown = event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      this._activate();
    };
    this._update();
  }

  /** Redraws the label, colors and check mark, but only if one of them changed. */
  _update() {
    if (!this._els) return;
    const { entity, name, roomName } = this._config;
    const states = this._hass?.states;

    const label = name || sceneDisplayName(states, entity, roomName);
    const [from, to] = sceneColors(states, entity, this._config);
    const usable = Boolean(states?.[entity] && states[entity].state !== 'unavailable');
    const info = scenePlayback(states, entity);
    const selected = usable && (info.active === 'unknown'
      ? selections.get(this._roomId)?.sceneId === entity
      : ['static', 'dynamic_palette'].includes(info.active));
    const playing = info.active === 'dynamic_palette';
    const companionService = info.companion && Boolean(this._hass?.services?.hue_scene_palette_companion?.recall_scene);
    const canPlay = companionService || Boolean(this._hass?.services?.hue?.activate_scene);
    const showPlayback = this._config.show_playback !== false && info.dynamic;
    const effects = !info.dynamic ? info.effects : [];
    const effectLabel = effects.length ? 'Special effect: ' + effects.map(effect =>
      effect.replace(/_/g, ' ')).join(', ') : '';
    const effectIconName = effects.length === 1 && Object.prototype.hasOwnProperty.call(EFFECT_ICONS, effects[0])
      ? EFFECT_ICONS[effects[0]] : 'mdi:creation';
    const playbackEnabled = usable && (playing ? companionService : canPlay);
    const playbackLabel = playing ? 'Stop animation (recall static scene)' : 'Start dynamic scene';

    const drawn = JSON.stringify([label, from, to, selected, usable, showPlayback, playbackEnabled, playing, effects]);
    if (drawn === this._drawn) return;
    this._drawn = drawn;

    const { card, check, playback, playbackIcon, effectBadge, effectIcon } = this._els;
    this._els.label.textContent = label;
    card.setAttribute('aria-label', effectLabel ? label + ', ' + effectLabel : label);
    card.title = effectLabel;
    // The tile activates a scene; it is not a toggle, so mark the active one as current.
    if (selected) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
    card.setAttribute('aria-disabled', String(!usable));
    card.tabIndex = usable ? 0 : -1;
    card.style.opacity = usable ? '1' : '.45';
    card.style.background = `linear-gradient(145deg,${from},${to})`;
    card.style.borderColor = selected ? from : 'transparent';
    card.style.boxShadow = selected ? `0 0 0 1px ${from},0 0 14px ${from}55` : 'none';
    check.style.display = selected ? 'inline-flex' : 'none';
    effectBadge.hidden = !effects.length;
    effectIcon.setAttribute('icon', effectIconName);
    playback.hidden = !showPlayback;
    playback.disabled = !playbackEnabled;
    playback.title = playbackEnabled ? playbackLabel : 'Dynamic scene (playback control unavailable)';
    playback.setAttribute('aria-label', playback.title);
    playbackIcon.setAttribute('icon', playing ? 'mdi:pause' : 'mdi:play');
  }

  // ---- selection -----------------------------------------------------------------

  async _activate(mode = this._config.activation_mode) {
    if (!this._hass || this._els.card.getAttribute('aria-disabled') === 'true') return;
    const config = this._config;
    const { entity } = config;
    const roomId = this._roomId;
    try {
      await recallScene(this._hass, entity, mode);
      if (this._config === config && roomId) setSelection(roomId, entity);
    } catch (error) {
      reportActivationError(this, error, 'hue-scene-card');
    }
  }

  /**
   * If this tile is the selected one, checks whether the room's light still
   * looks the way the scene left it, and clears the selection if not.
   * Note: dynamic (animated) scenes keep changing the light, so their check
   * mark clears itself soon after the settle time.
   */
  _clearSelectionIfLightChanged() {
    if (scenePlayback(this._hass.states, this._config.entity).active !== 'unknown') return;
    const selection = selections.get(this._roomId);
    if (selection?.sceneId !== this._config.entity) return;

    const light = this._hass.states[this._roomId];
    if (!light || ['unknown', 'unavailable'].includes(light.state)) {
      setSelection(this._roomId, null);
      return;
    }
    const snapshot = snapshotOf(light);

    const settling = Date.now() - selection.time < SELECTION_SETTLE_MS;
    if (settling || selection.lightSnapshot === null) {
      selection.lightSnapshot = snapshot; // still applying: this is the scene's own look
    } else if (snapshot !== selection.lightSnapshot) {
      setSelection(this._roomId, null);
    }
  }
}

class HueSceneGrid extends HTMLElement {
  static getConfigForm() { return cardConfigForm('grid'); }
  static getStubConfig(hass, entities, fallback) { return stubConfig('grid', hass, entities, fallback); }

  // ---- Home Assistant card API -------------------------------------------------

  setConfig(config) {
    if (!config?.room) throw new Error('hue-scene-grid: "room" (a light entity) is required');
    this._config = normalizeConfig(config, 'grid');
    this._columns = this._config.columns;

    this._scroll?.disconnect();
    this._scroll = createScrollGrid({
      label: 'Room scenes', itemLabel: 'scenes', columns: this._columns, gap: 12, rowSize: SCENE_HEIGHT + 'px',
    });
    this.replaceChildren(this._scroll.wrap);
    this._grid = this._scroll.grid;
    this._tiles = [];
    this._sceneIds = null; // forces the tiles to be recreated
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() { this._scroll?.observe(); }
  disconnectedCallback() { this._scroll?.disconnect(); }

  getCardSize() {
    return 4; // Two scene rows regardless of scene count.
  }

  // ---- rendering -----------------------------------------------------------------

  _render() {
    if (!this._config || !this._hass) return;
    const { room } = this._config;
    const states = this._hass.states;
    const roomName = states[room]?.attributes?.friendly_name ?? '';

    // Alphabetical by label. Copied first: sceneIdsForRoom returns a shared array.
    const label = id => sceneDisplayName(states, id, roomName);
    const sceneIds = [...sceneIdsForRoom(states, room, this._config, this._hass.entities, this._hass.devices)].sort((a, b) => label(a).localeCompare(label(b)));

    // Recreate the tiles only when the list of scenes or the room name changes;
    // the room name is used to shorten tile labels.
    const key = JSON.stringify([roomName, sceneIds]);
    if (key !== this._sceneIds) {
      this._sceneIds = key;
      this._tiles = sceneIds.map(entity => {
        const tile = document.createElement('hue-scene-card');
        tile.setConfig({ ...this._config, entity, room, roomName });
        tile.style.scrollSnapAlign = 'start';
        tile.style.minWidth = '0';
        return tile;
      });
      // Center short lists at the configured tile width; keep overflow reachable.
      this._grid.style.justifyContent = Math.ceil(sceneIds.length / 2) < this._columns ? 'center' : 'start';
      this._grid.replaceChildren(...this._tiles);
      if (this.isConnected) this._scroll.observe();
    }
    for (const tile of this._tiles) tile.hass = this._hass;
  }
}

if (!customElements.get('hue-scene-card')) customElements.define('hue-scene-card', HueSceneCard);
if (!customElements.get('hue-scene-grid')) customElements.define('hue-scene-grid', HueSceneGrid);

// Lists the cards in the dashboard's "Add card" dialog.
window.customCards = window.customCards || [];
window.customCards.push(
  { type: 'hue-scene-grid', name: 'Hue scene grid', description: 'All scenes of a room as tiles.' },
  { type: 'hue-scene-card', name: 'Hue scene card', description: 'A single scene tile.' },
);

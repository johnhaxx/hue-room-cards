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
 * The check mark: tapping a tile marks it as the room's selected scene. Home
 * Assistant does not report which Hue scene is active, so the mark is kept
 * here, in this browser, and is cleared as soon as the room's light changes
 * some other way. It does not survive a page reload, and scenes started
 * elsewhere (room card shortcuts, the Hue app) are not marked.
 */
import { normalizeConfig } from './config.js';
import { cardConfigForm, stubConfig } from './card-editor.js';
import { roomLightForScene, sceneColors, sceneDisplayName, sceneIdsForRoom } from './hue-scenes.js';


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

const TILE_HTML = `
  <ha-card role="button" tabindex="0" style="
    position:relative;
    display:flex;
    align-items:flex-end;
    height:100px;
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
      padding:12px;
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
    this._roomId ??= roomLightForScene(hass.states, this._config.entity, hass.entities, hass.devices);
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
    this.innerHTML = TILE_HTML;
    this._els = {
      card: this.querySelector('ha-card'),
      label: this.querySelector('.scene-name span'),
      check: this.querySelector('.scene-name ha-icon'),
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
    const selected = usable && selections.get(this._roomId)?.sceneId === entity;

    const drawn = JSON.stringify([label, from, to, selected, usable]);
    if (drawn === this._drawn) return;
    this._drawn = drawn;

    const { card, check } = this._els;
    this._els.label.textContent = label;
    card.setAttribute('aria-label', label);
    card.setAttribute('aria-pressed', String(selected));
    card.setAttribute('aria-disabled', String(!usable));
    card.tabIndex = usable ? 0 : -1;
    card.style.opacity = usable ? '1' : '.45';
    card.style.background = `linear-gradient(145deg,${from},${to})`;
    card.style.borderColor = selected ? from : 'transparent';
    card.style.boxShadow = selected ? `0 0 0 1px ${from},0 0 14px ${from}55` : 'none';
    check.style.display = selected ? 'inline-flex' : 'none';
  }

  // ---- selection -----------------------------------------------------------------

  async _activate() {
    if (!this._hass || this._els.card.getAttribute('aria-disabled') === 'true') return;
    const { entity } = this._config;
    try {
      await this._hass.callService('scene', 'turn_on', { entity_id: entity });
      if (this._roomId) setSelection(this._roomId, entity);
    } catch (error) {
      console.error('hue-scene-card: could not activate scene', error);
    }
  }

  /**
   * If this tile is the selected one, checks whether the room's light still
   * looks the way the scene left it, and clears the selection if not.
   * Note: dynamic (animated) scenes keep changing the light, so their check
   * mark clears itself soon after the settle time.
   */
  _clearSelectionIfLightChanged() {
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

    // Two fixed rows; additional scene columns scroll horizontally.
    // Use the configured column count to preserve the familiar tile width.
    const gap = 12;
    const tileWidth = `calc((100% - ${gap * (this._columns - 1)}px) / ${this._columns})`;
    this.innerHTML = `
      <div class="scene-scroll-wrap" style="position:relative"><div class="hue-scene-scroll" role="region" aria-label="Room scenes" tabindex="0" style="
        overflow-x:auto;
        overflow-y:hidden;
        overscroll-behavior-x:contain;
        -webkit-overflow-scrolling:touch;
        scrollbar-width:thin;
        scroll-snap-type:x proximity;
        width:100%;
      ">
        <div class="hue-scene-scroll-grid" style="
          display:grid;
          grid-auto-flow:column;
          grid-template-rows:repeat(2,100px);
          grid-auto-columns:${tileWidth};
          gap:${gap}px;
          width:100%;
        "></div>
      </div>
      <button class="scene-next" aria-label="More scenes" style="position:absolute;right:0;top:0;bottom:0;width:44px;border:0;color:white;background:linear-gradient(270deg,#151518d9,transparent);font-size:30px;">&#8250;</button>
      <button class="scene-prev" aria-label="Previous scenes" style="position:absolute;left:0;top:0;bottom:0;width:44px;border:0;color:white;background:linear-gradient(90deg,#151518d9,transparent);font-size:30px;">&#8249;</button></div>`;

    const scroller = this.querySelector('.hue-scene-scroll');
    const next = this.querySelector('.scene-next');
    const prev = this.querySelector('.scene-prev');
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      prev.hidden = scroller.scrollLeft < 3;
      next.hidden = max < 3 || scroller.scrollLeft >= max - 3;
    };
    scroller.addEventListener('scroll', update, {passive:true});
    next.onclick = () => scroller.scrollBy({left:scroller.clientWidth * .8,behavior:'smooth'});
    prev.onclick = () => scroller.scrollBy({left:-scroller.clientWidth * .8,behavior:'smooth'});
    this._updateHints = update;
    this._grid = this.querySelector(".hue-scene-scroll-grid");
    this._tiles = [];
    this._sceneIds = null; // forces the tiles to be recreated
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() { if (this._updateHints) requestAnimationFrame(this._updateHints); }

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

    // Recreate the tiles only when the list of scenes changes.
    const key = sceneIds.join('|');
    if (key !== this._sceneIds) {
      this._sceneIds = key;
      this._tiles = sceneIds.map(entity => {
        const tile = document.createElement('hue-scene-card');
        tile.setConfig({ ...this._config, entity, room, roomName });
        return tile;
      });
      this._grid.replaceChildren(...this._tiles);
      requestAnimationFrame(this._updateHints);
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

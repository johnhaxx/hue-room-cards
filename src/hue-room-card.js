/**
 * <hue-room-card> - one room: power switch, brightness slider, scene shortcuts.
 * The background takes the colors of the scene that was used last.
 *
 * Config:
 *   entity         (required) the room's light, e.g. light.example_room
 *   name           text to show; defaults to the light's friendly name
 *   icon           defaults to mdi:lightbulb-group
 *   path           dashboard view to open when the name is tapped
 *   dashboard      dashboard that `path` belongs to; defaults to current dashboard
 *   detail         true = plain version for the room's own page: no scene
 *                  shortcuts, no scene-colored background, no navigation
 *   additional_power_entities  optional lights included in power only, not dimming/scenes
 *   media_player   optional media_player entity for a volume slider
 *   tablet_layout  true = compact two-row layout
 *   compact_mode   true = reduced vertical spacing (non-tablet layout)
 *   background_opacity  0-100; opacity of the neutral background (default 100)
 *   scene_color_opacity  0-100; scene palette opacity (default 100)
 *   glass_effect   true = optional frosted surface behind the room background
 *
 * How it works: the DOM is built once (_build). After that, every Home
 * Assistant update only adjusts what changed (_update). Taps and drags update
 * the UI immediately, then wait for Home Assistant to confirm (_pending).
 */
import { ROOM_CARD_CSS } from './hue-room-styles.js';
import { FALLBACK_COLORS } from './hue-colors.js';
import { bindDragSlider } from './drag-slider.js';
import { activeSceneId, chooseShortcuts, rankByActivation, recallScene, sceneColors, sceneDisplayName, sceneIdsForRoom } from './hue-scenes.js';
import { reportActivationError } from './notify.js';

import { normalizeConfig } from './config.js';
import { cardConfigForm, stubConfig } from './card-editor.js';
import { environmentReadings, formatReading } from './environment.js';

const DEFAULT_ICON = 'mdi:lightbulb-group';


// After a tap or drag, ignore what Home Assistant reports for up to this long,
// so the control does not jump back while the lights are still catching up.
const PENDING_TIMEOUT_MS = 5000;
const BRIGHTNESS_TOLERANCE = 3; // percent; the reported value is rounded
const VOLUME_SET_FEATURE = 4; // Home Assistant MediaPlayerEntityFeature.VOLUME_SET
const KEYBOARD_STEP = 5; // percent per arrow key
const THUMB_TITLE = 'Drag to adjust. Tap for more controls.';

const BG_DETAIL = 'linear-gradient(155deg,#34363b,#202226)';
const BG_OFF = 'linear-gradient(155deg,#37393b,#252729)';
const BG_NO_SCENE = 'linear-gradient(155deg,#49474b,#29282d)';

const clamp = (value, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
const available = state => Boolean(state && !['unavailable', 'unknown'].includes(state.state));

function setSliderEnabled(track, enabled) {
  track.setAttribute('aria-disabled', String(!enabled));
  track.tabIndex = enabled ? 0 : -1;
}

/** The light's brightness as 1-100. A light that is off counts as 1. */
function brightnessPct(light) {
  return clamp(Math.round(((light?.attributes?.brightness ?? 0) * 100) / 255), 1, 100);
}

/** The scene's gradient with a dark overlay that gets stronger as the room gets dimmer. */
function sceneBackground([from, to], brightness) {
  const level = clamp(brightness / 255, 0, 1);
  const overlay = `rgba(15,15,22,${(0.14 + (1 - level) * 0.72).toFixed(2)})`;
  return `linear-gradient(145deg,${overlay},${overlay}),linear-gradient(145deg,${from},${to})`;
}

class HueRoomCard extends HTMLElement {
  static getConfigForm() { return cardConfigForm('room'); }
  static getStubConfig(hass, entities, fallback) { return stubConfig('room', hass, entities, fallback); }

  // ---- Home Assistant card API -------------------------------------------------

  setConfig(config) {
    if (!config?.entity) throw new Error('hue-room-card: "entity" is required');
    if (this._config?.media_player !== config.media_player) {
      this._lastReportedVolume = undefined;
      this._lastRequestedVolume = undefined;
      this._volumeRequest = null;
    }
    this._config = normalizeConfig(config, 'room');
    // Keyboard input for the previous configuration is discarded, not sent.
    this._sliders?.forEach(slider => slider.cancel());
    this._sliders = [];
    this._clearPendingTimers();
    this._pending = null;
    this._volumePending = null;
    this._dragging = false;
    this._volumeDragging = false;
    this._built = false; // rebuild from scratch with the new config
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    this._render();
  }

  disconnectedCallback() {
    // Removing a card must never send a delayed control command.
    this._sliders?.forEach(slider => slider.cancel());
    this._clearPendingTimers();
    this._pending = null;
    this._volumePending = null;
    this._dragging = false;
    this._volumeDragging = false;
  }

  _clearPendingTimers() {
    clearTimeout(this._lightTimer);
    clearTimeout(this._volumeTimer);
  }

  _scheduleRefresh(kind, request) {
    const timer = kind === 'volume' ? '_volumeTimer' : '_lightTimer';
    const field = kind === 'volume' ? '_volumePending' : '_pending';
    clearTimeout(this[timer]);
    this[timer] = setTimeout(() => {
      if (this[field] === request && this.isConnected) this._render();
    }, PENDING_TIMEOUT_MS + 10);
  }

  getCardSize() {
    return 3;
  }

  // ---- rendering -----------------------------------------------------------------

  _render() {
    if (!this._config || !this._hass) return;
    if (!this._built) this._build();
    this._update();
  }

  /** Creates the DOM and event handlers. Runs once per config. */
  _build() {
    const { name, icon, tablet_layout: tablet, compact_mode: compact, glass_effect: glass } = this._config;

    this.innerHTML = `
      <ha-card class="hue-room${tablet ? ' hue-room--tablet' : compact ? ' hue-room--compact' : ''}${glass ? ' hue-room--glass' : ''}">
        <style>${ROOM_CARD_CSS}</style>
        <div class="hue-background" aria-hidden="true">
          <div class="hue-bg-layer"></div>
          <div class="hue-bg-layer" style="opacity:0"></div>
        </div>
        <div class="body">
          <div class="head">
            <div class="name"><ha-icon></ha-icon><span></span></div>
            <div class="room-readings" hidden></div><div class="shortcuts"></div>
            <button type="button" class="power"><span class="knob"></span></button>
          </div>
          <div class="brightness-track" role="slider" tabindex="0"
               aria-label="Brightness" aria-valuemin="1" aria-valuemax="100">
            <div class="brightness-fill"></div>
            <div class="brightness-thumb"></div>
          </div>
          <div class="volume-row" hidden>
            <ha-icon icon="mdi:volume-high"></ha-icon>
            <div class="volume-track" role="slider" tabindex="0" aria-label="Speaker volume" aria-valuemin="0" aria-valuemax="100">
              <div class="volume-fill"></div><div class="volume-thumb"></div>
            </div>
          </div>
        </div>
      </ha-card>`;

    const find = selector => this.querySelector(selector);
    // Other versions of these light-DOM cards may share the .hue-room
    // stylesheet. Set the surface locally so their opaque backgrounds cannot
    // win by stylesheet order. HA also uses this variable in its shadow host.
    const surface = find('ha-card');
    // The glass tint is independent of scene/background opacity, so the card
    // still has a visible surface when the room background is fully faded.
    const surfaceColor = glass ? 'rgba(28, 32, 36, 0.22)' : 'transparent';
    surface.style.background = surfaceColor;
    surface.style.setProperty('--ha-card-background', surfaceColor);
    this._els = {
      background: find('.hue-background'),
      layers: [...this.querySelectorAll('.hue-bg-layer')],
      name: find('.name'),
      shortcuts: find('.shortcuts'),
      power: find('.power'),
      track: find('.brightness-track'),
      thumb: find('.brightness-thumb'),
      volumeRow: find('.volume-row'),
      volumeTrack: find('.volume-track'),
      volumeThumb: find('.volume-thumb'),
    };

    // Text from the config is set here rather than in the template above, so
    // it can never be interpreted as HTML.
    const roomName = name ?? this._lightName();
    find('.name span').textContent = roomName;
    find('.name ha-icon').setAttribute('icon', icon || DEFAULT_ICON);
    this._els.power.setAttribute('aria-label', `${roomName} power`);

    // Start clean: nothing drawn yet, no interaction in progress.
    this._background = null;
    this._visibleLayer = 0;
    this._shortcutIds = null;
    this._pending = null;
    this._dragging = false;
    this._volumeDragging = false;
    this._volumePending = null;
    this._els.volumeRow.hidden = !this._config.media_player;

    this._bindNavigation();
    this._bindPower();
    this._bindSlider();
    this._bindVolumeSlider();
    this._readingsKey = null;
    this._built = true;
  }

  /** Brings the card in line with the current Home Assistant state. */
  _update() {
    const { entity, detail } = this._config;
    const states = this._hass.states;
    const light = states[entity];
    const primaryOn = light?.state === 'on';
    const powerAvailable = [entity, ...this._config.additional_power_entities].some(id => available(states[id]));
    const modes = light?.attributes?.supported_color_modes;
    const dimmable = available(light) && !(Array.isArray(modes) && modes.length && modes.every(mode => mode === 'onoff' || mode === 'unknown'));
    const roomName = this._config.name ?? this._lightName();
    this._els.name.querySelector('span').textContent = roomName;
    this._els.power.setAttribute('aria-label', roomName + ' power');
    this._els.power.disabled = !powerAvailable;
    setSliderEnabled(this._els.track, dimmable);
    if (!dimmable) this._dragging = false;
    const on = primaryOn || (this._config.additional_power_entities || []).some(id => states[id]?.state === 'on');

    if (detail) {
      this._showBackground(BG_DETAIL);
    } else {
      const sceneIds = sceneIdsForRoom(states, entity, this._config, this._hass.entities, this._hass.devices);
      const recentIds = rankByActivation(states, sceneIds);
      this._showShortcuts(chooseShortcuts(sceneIds, recentIds, this._config.shortcuts));
      // The companion knows which scene is live; otherwise use the last activated one.
      const lastSceneId = activeSceneId(states, sceneIds) ?? recentIds[0];
      if (primaryOn) this._showLitBackground(light, lastSceneId);
      else this._showBackground(on ? BG_NO_SCENE : BG_OFF);
    }

    this._updateVolume();
    this._updateReadings();

    // Leave the controls alone while the user is dragging, or while a change
    // they just made has not been confirmed yet.
    if (this._dragging || this._isPending(this._pending?.kind === 'brightness' ? primaryOn : on, brightnessPct(light))) return;
    this._els.power.dataset.on = String(on);
    this._els.power.setAttribute('aria-pressed', String(on));
    this._showLevel(brightnessPct(light), !primaryOn);
  }

  _updateReadings() {
    const el = this.querySelector('.room-readings');
    const readings = environmentReadings(this._hass, this._config);
    const locale = this._hass.locale?.language;
    const key = JSON.stringify([readings, locale]);
    if (key === this._readingsKey) return;
    this._readingsKey = key;
    el.hidden = !readings.length;
    el.replaceChildren();
    for (const reading of readings) {
      const { id, kind } = reading;
      const text = formatReading(reading, locale);
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', kind + ': ' + text);
      const icon = document.createElement('ha-icon');
      icon.setAttribute('icon', kind === 'temperature' ? 'mdi:thermometer' : 'mdi:water-percent');
      button.append(icon, document.createTextNode(text));
      button.onclick = () => this.dispatchEvent(new CustomEvent('hass-more-info', {
        detail: { entityId: id }, bubbles: true, composed: true,
      }));
      el.append(button);
    }
  }

  _lightName() {
    return this._hass.states[this._config.entity]?.attributes?.friendly_name ?? '';
  }

  // ---- background ----------------------------------------------------------------

  _showLitBackground(light, lastSceneId) {
    if (!lastSceneId) return this._showBackground(BG_NO_SCENE);
    const colors = sceneColors(this._hass.states, lastSceneId, this._config);
    // Explicit neutral mode and missing palettes return the shared fallback.
    const opacity = colors === FALLBACK_COLORS
      ? this._config.background_opacity : this._config.scene_color_opacity;
    this._showBackground(sceneBackground(colors, light.attributes?.brightness ?? 255), opacity);
  }

  /** Crossfade the gradient and independently animate changes in group opacity. */
  _showBackground(background, opacity = this._config.background_opacity) {
    const value = String(opacity / 100);
    if (this._els.background.style.opacity !== value) this._els.background.style.opacity = value;
    if (background === this._background) return;
    const { layers } = this._els;

    if (this._background === null) {
      layers[this._visibleLayer].style.background = background; // first paint, no fade
    } else {
      const hidden = 1 - this._visibleLayer;
      layers[hidden].style.background = background;
      layers[hidden].style.opacity = '1';
      layers[this._visibleLayer].style.opacity = '0';
      this._visibleLayer = hidden;
    }
    this._background = background;
  }

  // ---- scene shortcuts -----------------------------------------------------------

  _showShortcuts(sceneIds) {
    const states = this._hass.states;
    const key = JSON.stringify(sceneIds.map(id => [id, sceneDisplayName(states, id, this._lightName()),
      Boolean(states[id] && states[id].state !== 'unavailable'), ...sceneColors(states, id, this._config)]));
    if (key === this._shortcutIds) return;
    this._shortcutIds = key;
    this._els.shortcuts.replaceChildren(...sceneIds.map(id => this._shortcutButton(id)));
  }

  _shortcutButton(sceneId) {
    const states = this._hass.states;
    const label = sceneDisplayName(states, sceneId, this._lightName());

    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = !states[sceneId] || states[sceneId].state === 'unavailable';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.style.background = `linear-gradient(145deg,${sceneColors(states, sceneId, this._config).join(',')})`;
    button.onclick = async () => {
      try { await recallScene(this._hass, sceneId, this._config.activation_mode); }
      catch (error) { reportActivationError(this, error, 'hue-room-card'); }
    };

    const icon = document.createElement('ha-icon');
    icon.setAttribute('icon', 'mdi:palette');
    button.append(icon);
    return button;
  }

  // ---- controls ------------------------------------------------------------------

  /** Moves the slider to a level (1-100) without telling Home Assistant. */
  _showLevel(pct, off = false) {
    this._level = clamp(Math.round(pct), 1, 100);
    this._els.track.style.setProperty('--pct', String(this._level));
    this._els.track.setAttribute('aria-valuenow', String(this._level));
    this._els.track.setAttribute('aria-valuetext', off ? 'Off' : this._level + '%');
  }

  _moreInfo(entityId) {
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      detail: { entityId }, bubbles: true, composed: true,
    }));
  }

  /** Sends the level to Home Assistant and holds the slider there until confirmed. */
  _commitLevel() {
    if (this._els.track.getAttribute('aria-disabled') === 'true') return;
    this._pending = { kind: 'brightness', value: this._level, time: Date.now() };
    this._scheduleRefresh('light', this._pending);
    this._callService('light', 'turn_on', {
      entity_id: this._config.entity,
      brightness_pct: this._level,
    });
  }

  /** True while a change the user just made is still waiting for Home Assistant to confirm it. */
  _isPending(on, pct) {
    const pending = this._pending;
    if (!pending) return false;

    const confirmed =
      pending.kind === 'power'
        ? on === pending.on
        : on && Math.abs(pct - pending.value) <= BRIGHTNESS_TOLERANCE;
    const expired = Date.now() - pending.time >= PENDING_TIMEOUT_MS;
    if (confirmed || expired) this._pending = null;
    return this._pending !== null;
  }

  async _callService(domain, service, data) {
    const request = this._pending;
    try {
      await this._hass.callService(domain, service, data);
    } catch (error) {
      console.error(`hue-room-card: ${domain}.${service} failed`, error);
      if (this._pending === request) {
        this._pending = null;
        this._render();
      }
    }
  }

  /** Updates volume independently of light state and pending light changes. */
  _updateVolume() {
    const entity = this._config.media_player;
    if (!entity) return;
    const player = this._hass.states[entity];
    const level = player?.attributes?.volume_level;
    const reported = typeof level === 'number' && Number.isFinite(level)
      ? Math.round(clamp(level, 0, 1) * 100) : undefined;
    const features = player?.attributes?.supported_features;
    const supportsVolume = Number.isInteger(features) ? Boolean(features & VOLUME_SET_FEATURE) : reported !== undefined;
    const usable = available(player) && supportsVolume;
    const { volumeRow, volumeTrack } = this._els;
    // Configuration determines visibility; state determines availability.
    volumeRow.hidden = false;
    setSliderEnabled(volumeTrack, usable);
    if (reported !== undefined && available(player)) this._lastReportedVolume = reported;
    if (!usable) {
      this._volumeDragging = false;
      this._volumePending = null;
    }
    if (usable && this._volumeDragging) return;

    const pending = this._volumePending;
    if (pending) {
      const confirmed = reported !== undefined && Math.abs(reported - pending.value) <= 2;
      const expired = Date.now() - pending.time >= PENDING_TIMEOUT_MS;
      if (!confirmed && !expired) return;
      this._volumePending = null;
    }
    // A successful service call is not a measured volume. Keep the last
    // requested setting only while the speaker provides no actual reading.
    if (reported !== undefined && available(player)) this._lastRequestedVolume = undefined;
    const requested = this._lastRequestedVolume;
    const display = reported ?? requested ?? this._lastReportedVolume;
    this._showVolume(display ?? 0);
    volumeTrack.dataset.unknown = String(display === undefined);
    const status = !available(player) ? 'Speaker unavailable'
      : !supportsVolume ? 'Volume control unavailable'
      : reported === undefined ? (requested !== undefined ? 'Last requested volume: ' + requested + '% (not reported by speaker)'
        : display === undefined ? 'Volume not reported' : 'Last reported volume: ' + display + '%')
      : display + '%';
    volumeTrack.setAttribute('aria-valuetext', status);
    volumeTrack.title = status;
  }

  _showVolume(value) {
    this._volumeLevel = clamp(Math.round(value), 0, 100);
    const track = this._els.volumeTrack;
    track.style.setProperty('--pct', String(this._volumeLevel));
    track.setAttribute('aria-valuenow', String(this._volumeLevel));
    track.setAttribute('aria-valuetext', this._volumeLevel + '%');
    track.dataset.unknown = 'false';
  }

  async _commitVolume() {
    if (this._els.volumeTrack.getAttribute('aria-disabled') === 'true') return;
    const entity = this._config.media_player;
    const request = { value: this._volumeLevel, time: Date.now() };
    this._volumeRequest = request;
    this._volumePending = request;
    this._scheduleRefresh('volume', request);
    try {
      await this._hass.callService('media_player', 'volume_set', {
        entity_id: entity,
        volume_level: request.value / 100,
      });
      if (this._volumeRequest !== request || this._config.media_player !== entity) return;
      this._lastRequestedVolume = request.value;
    } catch (error) {
      if (this._volumeRequest !== request || this._config.media_player !== entity) return;
      console.error('hue-room-card: media_player.volume_set failed', error);
      if (this._volumePending === request) this._volumePending = null;
    }
    this._updateVolume();
  }

  _bindVolumeSlider() {
    if (!this._config.media_player) return;
    const { volumeTrack: track, volumeThumb: thumb } = this._els;
    thumb.title = THUMB_TITLE;
    this._sliders.push(bindDragSlider({
      track, thumb, getValue: () => this._volumeLevel ?? 0,
      preview: value => this._showVolume(value), commit: () => this._commitVolume(),
      reset: () => this._updateVolume(), setDragging: value => { this._volumeDragging = value; },
      isDragging: () => this._volumeDragging, step: KEYBOARD_STEP,
      onTap: () => this._moreInfo(this._config.media_player),
      // End would jump a speaker straight to full volume; Home (0) is safe.
      jumpKeys: ['Home'],
    }));
  }

  // ---- event handlers (attached once, in _build) -----------------------------------

  /** Tapping the room name opens the room's dashboard view. */
  _bindNavigation() {
    const { detail, path, dashboard } = this._config;
    if (detail || !path) return;

    const open = () => {
      const base = dashboard ? '/' + dashboard : location.pathname.split('/').slice(0, 2).join('/');
      const target = path.startsWith('/') ? path : base + '/' + path;
      // Only permit internal navigation, not protocol-relative or cross-origin URLs.
      if (target.startsWith('//') || target.includes(String.fromCharCode(92))) return;
      try {
        const url = new URL(target, location.origin);
        if (url.origin !== location.origin) return;
        history.pushState(null, '', url.pathname + url.search + url.hash);
      } catch { return; }
      window.dispatchEvent(new Event('location-changed')); // tells Home Assistant the URL changed
    };
    const { name } = this._els;
    name.setAttribute('role', 'link');
    name.tabIndex = 0;
    name.onclick = open;
    name.onkeydown = event => {
      if (event.key === 'Enter') open();
    };
  }

  _bindPower() {
    const { power } = this._els;
    power.onclick = () => {
      const on = power.dataset.on !== 'true';
      power.dataset.on = String(on);
      power.setAttribute('aria-pressed', String(on));
      this._pending = { kind: 'power', on, time: Date.now() };
      this._scheduleRefresh('light', this._pending);
      const extras = this._config.additional_power_entities || [];
      const targets = [...new Set([this._config.entity, ...extras])]
        .filter(id => available(this._hass.states[id]));
      if (!targets.length) return;
      this._callService('light', on ? 'turn_on' : 'turn_off', { entity_id: targets });
    };
  }

  /** Drag the thumb, use the arrow, Home and End keys, or tap the thumb for more-info. */
  _bindSlider() {
    const { track, thumb } = this._els;
    thumb.title = THUMB_TITLE;
    this._sliders.push(bindDragSlider({
      track, thumb, min: 1, getValue: () => this._level ?? 1,
      preview: value => this._showLevel(value), commit: () => this._commitLevel(),
      reset: () => this._update(), setDragging: value => { this._dragging = value; },
      isDragging: () => this._dragging, step: KEYBOARD_STEP,
      onTap: () => this._moreInfo(this._config.entity),
    }));
  }

}

if (!customElements.get('hue-room-card')) customElements.define('hue-room-card', HueRoomCard);

// Lists the card in the dashboard's "Add card" dialog.
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'hue-room-card',
  name: 'Hue room card',
  description: 'Room power, brightness and scene shortcuts.',
});

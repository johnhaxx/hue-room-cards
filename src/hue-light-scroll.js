import { createScrollGrid } from './scroll-grid.js';

/**
 * Keep native light tile controls, but compact their single bottom brightness
 * feature. Native tile internals may change; if unavailable leave the tile intact.
 */
export async function compactLightTile(card, config) {
  if (config.type !== 'tile' || !config.entity?.startsWith('light.') ||
      config.vertical || config.features_position === 'inline' ||
      config.features?.length !== 1 || config.features[0]?.type !== 'light-brightness' ||
      card.localName !== 'hui-tile-card') return;
  await customElements.whenDefined('hui-tile-card');
  await card.updateComplete;
  const root = card.shadowRoot;
  if (!root || root.querySelector('style[data-hue-compact-light]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-hue-compact-light', '');
  style.textContent = `
    hui-card-features[slot="features"] {
      --feature-height: 32px;
      padding-bottom: 6px !important;
    }
  `;
  root.append(style);
}

/** Resolve individual light members of the selected group, including nested
 * groups. Keep unavailable members visible and avoid cycles and duplicates. */
export function discoverLightCards(states, room, cache = new Map()) {
  const seen = new Set([room]);
  const cards = [];
  function attributes(id) {
    const light = states?.[id];
    if (!light || ['unavailable', 'unknown'].includes(light.state)) {
      return cache.get(id) ?? light?.attributes;
    }
    const attrs = light.attributes ?? {};
    cache.set(id, attrs);
    return attrs;
  }
  function visit(id) {
    if (typeof id !== 'string' || !/^light\.[a-z0-9_]+$/.test(id) || seen.has(id)) return;
    seen.add(id);
    const attrs = attributes(id);
    if (!attrs) return;
    if (Array.isArray(attrs.entity_id)) {
      attrs.entity_id.forEach(visit);
      return;
    }
    if (attrs.is_hue_group === true) return;
    const modes = attrs.supported_color_modes;
    const dimmable = Array.isArray(modes) && modes.some(mode => !['onoff', 'unknown'].includes(mode));
    const config = {type: 'tile', entity: id};
    if (dimmable) config.features = [{type: 'light-brightness'}];
    cards.push(config);
  }
  const members = attributes(room)?.entity_id;
  if (Array.isArray(members)) members.forEach(visit);
  return cards.sort((a, b) => a.entity.localeCompare(b.entity));
}

/** Scrollable, two-row container for ordinary Lovelace cards. */
class HueLightScroll extends HTMLElement {
  setConfig(config) {
    const manual = Array.isArray(config?.cards) && config.cards.length > 0;
    if (!manual && (config?.cards !== undefined ||
        typeof config?.room !== 'string' || !/^light\.[a-z0-9_]+$/.test(config.room))) {
      throw new Error('hue-light-scroll requires a nonempty cards array or a room light entity');
    }
    this.config = {...config, ...(manual ? {cards: [...config.cards]} : {})};
    this._key = null;
    this._memberCache = new Map();
    this._sync();
  }

  _sync() {
    if (!this.config) return;
    const cards = this.config.cards ?? discoverLightCards(this._hass?.states, this.config.room, this._memberCache);
    const key = JSON.stringify(cards);
    if (key === this._key) return;
    this._key = key;
    this._scroll?.disconnect();
    this._scroll = null;
    this._childrenCards = [];
    this.replaceChildren();
    const generation = this._generation = (this._generation ?? 0) + 1;
    if (!cards.length) {
      if (!this._hass?.states?.[this.config.room]) return;
      const message = document.createElement('ha-card');
      message.textContent = 'No individual lights found in this room.';
      this.replaceChildren(message);
      return;
    }
    this._build(generation, cards).catch(error => {
      if (generation !== this._generation) return;
      const message = document.createElement('ha-card');
      message.textContent = 'Could not create light cards: ' + error.message;
      this.replaceChildren(message);
    });
  }

  async _build(generation, cards) {
    const helpers = await window.loadCardHelpers();
    if (generation !== this._generation) return;
    this._scroll = createScrollGrid({
      label: 'Individual lights', itemLabel: 'lights', columns: 2, gap: 8,
    });
    const { grid, wrap } = this._scroll;
    this._childrenCards = cards.map(config => helpers.createCardElement(config));
    for (const card of this._childrenCards) {
      card.style.scrollSnapAlign = 'start';
      card.style.minWidth = '0';
      if (this._hass) card.hass = this._hass;
      grid.append(card);
    }
    this.replaceChildren(wrap);
    if (this.config.compact_lights !== false) {
      this._childrenCards.forEach((card, index) => {
        compactLightTile(card, cards[index]).catch(() => {
          // Native card rendering is still usable if compaction is unsupported.
        });
      });
    }
    if (this.isConnected) this._scroll.observe();
  }

  connectedCallback() { this._scroll?.observe(); }
  disconnectedCallback() { this._scroll?.disconnect(); }

  set hass(hass) {
    this._hass = hass;
    if (!this.config?.cards) this._sync();
    for (const card of this._childrenCards ?? []) card.hass = hass;
  }

  getCardSize() { return 4; }
}

if (!customElements.get('hue-light-scroll')) customElements.define('hue-light-scroll', HueLightScroll);

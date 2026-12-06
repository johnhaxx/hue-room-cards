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

/** Scrollable, two-row container for ordinary Lovelace cards. */
class HueLightScroll extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config?.cards) || !config.cards.length) {
      throw new Error('hue-light-scroll requires a nonempty cards array');
    }
    this.config = { ...config, cards: [...config.cards] };
    this._scroll?.disconnect();
    this._scroll = null;
    this._childrenCards = [];
    this.replaceChildren();
    const generation = this._generation = (this._generation ?? 0) + 1;
    this._build(generation).catch(error => {
      if (generation !== this._generation) return;
      const message = document.createElement('ha-card');
      message.textContent = 'Could not create light cards: ' + error.message;
      this.replaceChildren(message);
    });
  }

  async _build(generation) {
    const helpers = await window.loadCardHelpers();
    if (generation !== this._generation) return;
    this._scroll = createScrollGrid({
      label: 'Individual lights', itemLabel: 'lights', columns: 2, gap: 8,
    });
    const { grid, wrap } = this._scroll;
    this._childrenCards = this.config.cards.map(config => helpers.createCardElement(config));
    for (const card of this._childrenCards) {
      card.style.scrollSnapAlign = 'start';
      card.style.minWidth = '0';
      if (this._hass) card.hass = this._hass;
      grid.append(card);
    }

    this.replaceChildren(wrap);
    if (this.config.compact_lights !== false) {
      this._childrenCards.forEach((card, index) => {
        compactLightTile(card, this.config.cards[index]).catch(() => {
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
    for (const card of this._childrenCards ?? []) card.hass = hass;
  }

  getCardSize() { return 4; }
}

if (!customElements.get('hue-light-scroll')) customElements.define('hue-light-scroll', HueLightScroll);

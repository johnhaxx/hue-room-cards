/** Scrollable, two-row container for ordinary Lovelace cards. */
class HueLightScroll extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config?.cards) || !config.cards.length) {
      throw new Error('hue-light-scroll requires a nonempty cards array');
    }
    this.config = { ...config, cards: [...config.cards] };
    this._observer?.disconnect();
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
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;isolation:isolate;width:100%;min-width:0;overflow:hidden';
    const grid = document.createElement('div');
    grid.style.cssText = [
      'position:relative', 'z-index:0', 'width:100%', 'min-width:0', 'box-sizing:border-box',
      'display:grid', 'grid-template-rows:repeat(2,auto)', 'grid-auto-flow:column',
      'grid-auto-columns:calc((100% - 12px)/2)', 'gap:8px', 'overflow-x:auto',
      'padding:2px 2px 8px', 'scrollbar-width:thin', 'scroll-snap-type:x proximity',
      'overscroll-behavior-x:contain',
    ].join(';');
    grid.setAttribute('role', 'region');
    grid.setAttribute('aria-label', 'Individual lights');
    grid.tabIndex = 0;
    this._childrenCards = this.config.cards.map(config => helpers.createCardElement(config));
    for (const card of this._childrenCards) {
      card.style.scrollSnapAlign = 'start';
      card.style.minWidth = '0';
      if (this._hass) card.hass = this._hass;
      grid.append(card);
    }

    const previous = this._scrollButton(grid, -1);
    const next = this._scrollButton(grid, 1);
    const update = () => {
      const max = grid.scrollWidth - grid.clientWidth;
      previous.hidden = max < 3 || grid.scrollLeft < 3;
      next.hidden = max < 3 || grid.scrollLeft >= max - 3;
    };
    grid.addEventListener('scroll', update, { passive: true });
    wrap.append(grid, previous, next);
    this.replaceChildren(wrap);
    this._grid = grid;
    this._updateHints = update;
    this._observe();
    requestAnimationFrame(update);
  }

  _scrollButton(grid, direction) {
    const button = document.createElement('button');
    const forward = direction > 0;
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', forward ? 'More lights' : 'Previous lights');
    button.textContent = forward ? '\u203a' : '\u2039';
    button.style.cssText = [
      'position:absolute', forward ? 'right:4px' : 'left:4px', 'top:50%',
      'transform:translateY(-50%)', 'width:32px', 'height:40px', 'padding:0',
      'border:1px solid #ffffff40', 'border-radius:18px', 'color:white',
      'font-size:30px', 'line-height:1', 'z-index:2', 'cursor:pointer',
      'background:#17171de6', 'box-shadow:0 1px 6px #0008',
    ].join(';');
    button.onclick = () => grid.scrollBy({ left: direction * grid.clientWidth * .8, behavior: 'smooth' });
    return button;
  }

  _observe() {
    this._observer?.disconnect();
    if (!this.isConnected || !this._grid || !globalThis.ResizeObserver) return;
    this._observer = new ResizeObserver(this._updateHints);
    this._observer.observe(this._grid);
    for (const card of this._childrenCards) this._observer.observe(card);
  }

  connectedCallback() {
    this._observe();
    if (this._updateHints) requestAnimationFrame(this._updateHints);
  }
  disconnectedCallback() { this._observer?.disconnect(); }

  set hass(hass) {
    this._hass = hass;
    for (const card of this._childrenCards ?? []) card.hass = hass;
  }

  getCardSize() { return 4; }
}

if (!customElements.get('hue-light-scroll')) customElements.define('hue-light-scroll', HueLightScroll);

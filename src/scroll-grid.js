/** Shared two-row horizontal scroller for scenes and nested light cards. */
export function createScrollGrid({ label, itemLabel, columns, gap, rowSize = 'auto' }) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;isolation:isolate;width:100%;min-width:0;overflow:hidden';
  const scroller = document.createElement('div');
  scroller.style.cssText = [
    'position:relative', 'z-index:0', 'width:100%', 'min-width:0',
    'overflow-x:auto', 'overflow-y:hidden', 'overscroll-behavior-x:contain',
    '-webkit-overflow-scrolling:touch', 'scrollbar-width:thin', 'scroll-snap-type:x proximity',
  ].join(';');
  scroller.setAttribute('role', 'region');
  scroller.setAttribute('aria-label', label);
  scroller.tabIndex = 0;
  const grid = document.createElement('div');
  grid.style.cssText = [
    'display:grid', 'grid-auto-flow:column', 'width:100%', 'min-width:0',
    'grid-template-rows:repeat(2,' + rowSize + ')',
    'grid-auto-columns:calc((100% - ' + (gap * (columns - 1)) + 'px) / ' + columns + ')',
    'gap:' + gap + 'px',
  ].join(';');
  scroller.append(grid);

  function arrow(direction) {
    const forward = direction > 0;
    const button = document.createElement('button');
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', (forward ? 'More ' : 'Previous ') + itemLabel);
    button.textContent = forward ? '\u203a' : '\u2039';
    button.style.cssText = [
      'position:absolute', forward ? 'right:0' : 'left:0', 'top:0', 'bottom:0',
      'width:44px', 'padding:0', 'border:0', 'border-radius:0', 'color:white',
      'background:linear-gradient(' + (forward ? '270' : '90') + 'deg,#151518d9,transparent)',
      'font-size:30px', 'z-index:2', 'cursor:pointer',
    ].join(';');
    button.onclick = () => scroller.scrollBy({
      left: direction * scroller.clientWidth * .8, behavior: 'smooth',
    });
    return button;
  }

  const next = arrow(1);
  const previous = arrow(-1);
  const update = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    previous.hidden = max < 3 || scroller.scrollLeft < 3;
    next.hidden = max < 3 || scroller.scrollLeft >= max - 3;
  };
  scroller.addEventListener('scroll', update, { passive: true });
  wrap.append(scroller, next, previous);
  let observer;
  function disconnect() { observer?.disconnect(); }
  function observe() {
    disconnect();
    if (globalThis.ResizeObserver) {
      observer = new ResizeObserver(update);
      observer.observe(scroller);
      observer.observe(grid);
      for (const card of grid.children) observer.observe(card);
    }
    requestAnimationFrame(update);
  }

  return { wrap, scroller, grid, next, previous, update, observe, disconnect };
}

/** Shared drag-only pointer and keyboard interaction. */
export function bindDragSlider({ track, thumb, getValue, preview, commit, reset, setDragging, isDragging, min = 0, max = 100, step = 5 }) {
  let gesture = null;
  const enabled = () => track.getAttribute('aria-disabled') !== 'true';
  thumb.addEventListener('pointerdown', event => {
    if (!enabled() || event.button !== 0 || gesture) return;
    event.preventDefault();
    event.stopPropagation();
    gesture = { id: event.pointerId, x: event.clientX, value: getValue(), moved: false };
    setDragging(true);
    try { thumb.setPointerCapture(event.pointerId); }
    catch { gesture = null; setDragging(false); }
  });
  thumb.addEventListener('pointermove', event => {
    if (!enabled() || !isDragging() || gesture?.id !== event.pointerId) return;
    const delta = event.clientX - gesture.x;
    if (!gesture.moved && Math.abs(delta) < 3) return;
    const { width } = track.getBoundingClientRect();
    if (width <= 0) return;
    gesture.moved = true;
    preview(gesture.value + delta / width * (max - min));
  });
  const finish = (event, cancelled = false) => {
    if (gesture?.id !== event.pointerId) return;
    const changed = enabled() && !cancelled && isDragging() && gesture.moved && getValue() !== gesture.value;
    gesture = null;
    setDragging(false);
    if (changed) commit();
    else reset();
  };
  thumb.addEventListener('pointerup', event => finish(event));
  thumb.addEventListener('pointercancel', event => finish(event, true));
  thumb.addEventListener('lostpointercapture', event => finish(event, true));
  track.addEventListener('keydown', event => {
    if (!enabled() || gesture) return;
    const changes = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step };
    if (!Object.hasOwn(changes, event.key) && !['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    preview(event.key === 'Home' ? min : event.key === 'End' ? max : getValue() + changes[event.key]);
    commit();
  });
}

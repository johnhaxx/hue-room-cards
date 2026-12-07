/** Keyboard changes are sent once the keys have been released for this long. */
export const KEY_COMMIT_DELAY_MS = 300;
/** A press on the thumb that neither moves nor lasts longer than this is a tap. */
export const TAP_MAX_MS = 600;

const ARROW_STEPS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

/**
 * Shared drag-only pointer and keyboard interaction.
 *
 * - Dragging the thumb previews, and commits once on release.
 * - Tapping the track does nothing, so a stray touch never changes a level.
 * - Tapping the thumb without moving calls onTap: the single-pointer
 *   alternative to dragging (the card opens the entity's more-info dialog).
 * - Arrow keys (and the allowed jump keys) preview immediately; the value is
 *   committed once, KEY_COMMIT_DELAY_MS after the last key, or on blur. Key
 *   auto-repeat therefore sends one service call, not dozens.
 *
 * Returns { flush, cancel } for pending keyboard input.
 */
export function bindDragSlider({
  track, thumb, getValue, preview, commit, reset, setDragging, isDragging, onTap,
  min = 0, max = 100, step = 5, jumpKeys = ['Home', 'End'],
}) {
  let gesture = null;
  let keyTimer = null;
  const enabled = () => track.getAttribute('aria-disabled') !== 'true';

  const cancel = () => {
    clearTimeout(keyTimer);
    keyTimer = null;
    gesture = null;
    setDragging(false);
  };
  const flush = () => {
    if (keyTimer === null) return;
    const valid = enabled() && isDragging();
    cancel();
    if (valid) commit();
    else reset();
  };

  thumb.addEventListener('pointerdown', event => {
    if (!enabled() || event.button !== 0 || gesture) return;
    event.preventDefault();
    event.stopPropagation();
    flush();
    gesture = { id: event.pointerId, x: event.clientX, value: getValue(), moved: false, time: Date.now() };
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
    const tapped = enabled() && !cancelled && isDragging() && !gesture.moved && Date.now() - gesture.time <= TAP_MAX_MS;
    gesture = null;
    setDragging(false);
    if (changed) {
      commit();
      return;
    }
    reset();
    if (tapped && onTap) onTap();
  };
  thumb.addEventListener('pointerup', event => finish(event));
  thumb.addEventListener('pointercancel', event => finish(event, true));
  thumb.addEventListener('lostpointercapture', event => finish(event, true));

  track.addEventListener('keydown', event => {
    if (!enabled() || gesture) return;
    const arrow = Object.prototype.hasOwnProperty.call(ARROW_STEPS, event.key);
    if (!arrow && !jumpKeys.includes(event.key)) return;
    event.preventDefault();
    // Hold off Home Assistant updates while keys are still being pressed.
    setDragging(true);
    preview(event.key === 'Home' ? min : event.key === 'End' ? max : getValue() + ARROW_STEPS[event.key] * step);
    clearTimeout(keyTimer);
    keyTimer = setTimeout(flush, KEY_COMMIT_DELAY_MS);
  });
  track.addEventListener('blur', flush);

  return { flush, cancel };
}

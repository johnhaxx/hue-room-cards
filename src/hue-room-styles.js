/**
 * CSS for hue-room-card.
 *
 * How it is wired to the card:
 *   - Every rule is scoped under .hue-room (the <ha-card>), so nothing leaks
 *     into other cards on the dashboard.
 *   - The card never rewrites this CSS. It changes two things and the CSS reacts:
 *       .power[data-on="true"]        -> the knob slides to the right
 *       --pct on .brightness-track    -> slider fill width and thumb position (1-100)
 *   - .hue-room--compact reduces vertical spacing; .hue-room--tablet uses a
 *     two-row header and takes precedence. Layout overrides follow base rules.
 *
 * Slider track, fill and thumb rules are shared by both controls.
 */
export const ROOM_CARD_CSS = `
.hue-room {
  position: relative;
  overflow: hidden;
  border: 0;
  border-radius: 22px;
  background: transparent;
  color: #f2f2f2;
}

/* Optional glass surface. Tint and shadow remain useful without blur support. */
.hue-room.hue-room--glass {
  --ha-card-backdrop-filter: blur(12px) saturate(1.08);
  -webkit-backdrop-filter: blur(12px) saturate(1.08);
  backdrop-filter: var(--ha-card-backdrop-filter);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.15), 0 4px 14px rgba(0,0,0,.20);
}

/* Fade the entire background, including its neutral base, independently of the controls. */
.hue-room .hue-background {
  background: #252729;
  transition: opacity .9s ease-in-out;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  pointer-events: none;
}

/* Two stacked layers; the card crossfades between them when the background changes. */
.hue-room .hue-bg-layer {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  pointer-events: none;
  transition: opacity .9s ease-in-out;
}

.hue-room .body { position: relative; z-index: 1; padding: 15px; }
.hue-room .head { display: flex; align-items: center; gap: 7px; }

/* Room name and icon */
.hue-room .name {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}
.hue-room .name[role="link"] { cursor: pointer; }
.hue-room .name span {
  font-size: 15px;
  font-weight: 600;
  text-shadow: 0 1px 4px rgba(0,0,0,.72), 0 0 12px rgba(0,0,0,.35);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hue-room .name ha-icon { --mdc-icon-size: 23px; }

/* Scene shortcut buttons */
.hue-room .shortcuts { display: flex; gap: 5px; flex-shrink: 0; max-width: 55%; overflow-x: auto; scrollbar-width: thin; }
.hue-room .shortcuts button {
  display: grid;
  place-items: center;
  flex: 0 0 31px;
  width: 31px;
  height: 31px;
  border: 1px solid #ffffff50;
  border-radius: 50%;
  color: white;
  cursor: pointer;
}
.hue-room .shortcuts ha-icon { --mdc-icon-size: 17px; }

/* Power switch */
.hue-room .power {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex: 0 0 39px;
  width: 39px;
  height: 33px;
  padding: 3px;
  border: 0;
  border-radius: 22px;
  background: #7776;
  cursor: pointer;
}
.hue-room .power[data-on="true"] { justify-content: flex-end; }
.hue-room .knob {
  width: 27px;
  height: 27px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 5px #0005;
}

/* Brightness slider */
.hue-room .brightness-track,
.hue-room .volume-track {
  --pct: 0;
  position: relative;
  display: flex;
  align-items: center;
  height: 28px;
  touch-action: pan-y;
}
.hue-room .brightness-track::before,
.hue-room .volume-track::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 7px;
  border-radius: 8px;
  background: #9996;
}
.hue-room .brightness-fill,
.hue-room .volume-fill {
  position: absolute;
  left: 0;
  width: calc(var(--pct) * 1%);
  height: 7px;
  border-radius: 8px;
  background: linear-gradient(90deg, #ffffff90, #ffffffdd);
}
.hue-room .brightness-thumb,
.hue-room .volume-thumb {
  position: absolute;
  left: calc(var(--pct) * 1% - 12px);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 2px 6px #0005;
  touch-action: none;
  cursor: grab;
}
/*
 * Invisible touch target around the 24px thumb: 44px wide, and only as tall
 * as the gaps around the track allow. Keep it clear of the header controls.
 * The track itself still ignores taps.
 */
.hue-room .brightness-thumb::before,
.hue-room .volume-thumb::before {
  content: '';
  position: absolute;
  top: -7px;
  right: -10px;
  bottom: -7px;
  left: -10px;
}
/* The tablet head row overlaps the thumb's top pixel: start below it, extend downward. */
.hue-room--tablet .brightness-thumb::before,
.hue-room--tablet .volume-thumb::before { top: 1px; bottom: -2px; }

.hue-room .brightness-track { --pct: 1; margin-top: 12px; }

/* Speaker volume: shares the brightness slider's track, fill and thumb styling. */
.hue-room .volume-row { display: flex; align-items: center; gap: 9px; margin-top: 5px; }
.hue-room .volume-row[hidden] { display: none; }
.hue-room .volume-track[data-unknown="true"] .volume-fill { opacity: 0; }
.hue-room .volume-track[data-unknown="true"] .volume-thumb {
  box-sizing: border-box;
  background: transparent;
  border: 2px dashed #ffffff90;
}
.hue-room .volume-row ha-icon { --mdc-icon-size: 19px; flex: 0 0 19px; opacity: .85; }
.hue-room .volume-track { flex: 1; min-width: 0; }
/* Compact mode preserves control sizes and clearance for the enlarged thumb. */
.hue-room--compact .body { padding: 8px 15px 10px; }
.hue-room--compact .brightness-track { margin-top: 6px; }
.hue-room--compact .volume-row { margin-top: 10px; }

.hue-room--tablet .volume-row { margin-top: 3px; }
.hue-room--tablet .volume-track { height: 20px; }
.hue-room--tablet .volume-row ha-icon { --mdc-icon-size: 16px; flex-basis: 16px; }

/* ---- Tablet layout: name on its own row, shortcuts and power on the row below ---- */
.hue-room--tablet .body { padding: 8px 12px; }
.hue-room--tablet .head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  grid-template-rows: 20px 29px;
  gap: 2px 6px;
  align-items: center;
}
.hue-room--tablet .name { grid-column: 1 / 4; grid-row: 1; width: 100%; }
.hue-room--tablet .name span { font-size: 14px; overflow: visible; text-overflow: clip; }
.hue-room--tablet .shortcuts { max-width: 100%; min-width: 0; grid-column: 2; grid-row: 2; justify-self: end; }
.hue-room--tablet .power { grid-column: 3; grid-row: 2; }
.hue-room--tablet .brightness-track { height: 20px; margin-top: 3px; }
.hue-room--tablet .shortcuts button { flex-basis: 27px; width: 27px; height: 27px; }
.hue-room--tablet .shortcuts ha-icon { --mdc-icon-size: 15px; }

.hue-room .room-readings { display:flex; gap:5px; align-items:center; flex-shrink:0; }
.hue-room .room-readings[hidden] { display:none; }
.hue-room .room-readings button { display:flex; align-items:center; gap:2px; border:0; background:transparent; color:inherit; opacity:.8; padding:3px; font-size:12px; cursor:pointer; }
.hue-room .room-readings ha-icon { --mdc-icon-size:15px; }
.hue-room button:disabled,
.hue-room [aria-disabled="true"] { opacity: .45; cursor: not-allowed; }
.hue-room button:focus-visible,
.hue-room [tabindex]:focus-visible { outline: 2px solid white; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .hue-room .hue-background,
  .hue-room .hue-bg-layer { transition: none; }
}
`;

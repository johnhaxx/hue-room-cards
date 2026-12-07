import { PlaybackUnavailableError } from './hue-scenes.js';

/**
 * Report a failed scene activation. Service-call failures are already shown
 * by Home Assistant as a toast; a request the card refuses before calling any
 * service would otherwise fail silently, so it gets its own notification.
 */
export function reportActivationError(element, error, source) {
  console.error(source + ': scene activation failed', error);
  if (!(error instanceof PlaybackUnavailableError)) return;
  element.dispatchEvent(new CustomEvent('hass-notification', {
    detail: { message: error.message }, bubbles: true, composed: true,
  }));
}

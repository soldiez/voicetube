function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target.isContentEditable);
}

function isInteractiveControl(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'a' || tag === 'select') return true;
  if (tag === 'button') {
    // Дозволяємо стрілки на головній кнопці «Говорити», бо фокус повертається на неї після кожної дії
    return target.id !== 'btn-speak';
  }
  return false;
}

/**
 * Клавіатурний контролер (FR-01, FR-02, ТЗ-8):
 * - Escape: перше натискання зупиняє мовлення й слухання; повторне (коли тиша) ставить відео на паузу.
 * - Глобальний Space: лише якщо увімкнено окремим налаштуванням `isGlobalSpaceEnabled()`.
 * - Тактильні стрілки (лише коли відео активне PLAYING/PAUSED):
 *   ←/→ перемотування ±10 с (Shift+←/→ ±60 с), ↑/↓ гучність ±10%.
 * - Ніяких гарячих клавіш на літери.
 * - Ігнорує поля вводу та сторонні інтерактивні елементи.
 */
export function createKeyboardController({
  win = globalThis.window,
  isEnabled = () => true,
  isGlobalSpaceEnabled = () => false,
  isSpeakingOrListening = () => false,
  isPlayerActive = () => false,
  isArrowKeysEnabled = () => true,
  getSeekStep = () => 10,
  getSeekShiftStep = () => 60,
  getVolumeStep = () => 10,
  onStopSpeechAndListening = () => {},
  onPauseVideo = () => {},
  onToggleListen = () => {},
  onSeek = () => {},
  onVolumeDelta = () => {}
} = {}) {
  function onKeyDown(event) {
    if (!isEnabled()) return;
    if (isEditableTarget(event.target)) return;

    if (event.key === 'Escape') {
      if (isSpeakingOrListening()) {
        onStopSpeechAndListening();
      } else {
        onStopSpeechAndListening();
        onPauseVideo();
      }
      return;
    }

    if ((event.code === 'Space' || event.key === ' ') && isGlobalSpaceEnabled()) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const tag = String(event.target?.tagName || '').toLowerCase();
      // Нативна кнопка сама обробляє Space
      if (tag === 'button' || tag === 'a') return;
      event.preventDefault();
      onToggleListen();
      return;
    }

    if (
      isArrowKeysEnabled() &&
      isPlayerActive() &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      !isInteractiveControl(event.target)
    ) {
      const seekStep = Number(getSeekStep()) || 10;
      const seekShiftStep = Number(getSeekShiftStep()) || 60;
      const volumeStep = Number(getVolumeStep()) || 10;
      if (event.key === 'ArrowLeft') {
        event.preventDefault?.();
        onSeek(event.shiftKey ? -seekShiftStep : -seekStep);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault?.();
        onSeek(event.shiftKey ? seekShiftStep : seekStep);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault?.();
        onVolumeDelta(volumeStep);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault?.();
        onVolumeDelta(-volumeStep);
      }
    }
  }

  function attach() {
    win?.addEventListener?.('keydown', onKeyDown);
  }

  function detach() {
    win?.removeEventListener?.('keydown', onKeyDown);
  }

  return { attach, detach, handleKeyDown: onKeyDown };
}

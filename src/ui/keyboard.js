function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target.isContentEditable);
}

/**
 * Клавіатурний контролер (FR-01, FR-02, ТЗ-8):
 * - Escape: перше натискання зупиняє мовлення й слухання; повторне (коли тиша) ставить відео на паузу.
 * - Глобальний Space: лише якщо увімкнено окремим налаштуванням `isGlobalSpaceEnabled()`.
 * - Ніяких гарячих клавіш на літери.
 * - Ігнорує поля вводу.
 */
export function createKeyboardController({
  win = globalThis.window,
  isEnabled = () => true,
  isGlobalSpaceEnabled = () => false,
  isSpeakingOrListening = () => false,
  onStopSpeechAndListening = () => {},
  onPauseVideo = () => {},
  onToggleListen = () => {}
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

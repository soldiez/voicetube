/**
 * Керує ARIA live-регіонами role="status" та role="alert" (FR-80, FR-81, WCAG 4.1.3).
 * Обидва елементи повинні бути в DOM із моменту завантаження сторінки.
 */
export function createAnnouncer({ statusNode, alertNode, doc = globalThis.document } = {}) {
  function write(node, message) {
    if (!node) return;
    const text = String(message || '').trim();
    if (!text) return;
    node.textContent = '';
    const apply = () => {
      node.textContent = text;
    };
    if (typeof doc?.defaultView?.queueMicrotask === 'function') {
      doc.defaultView.queueMicrotask(apply);
    } else {
      apply();
    }
  }

  return {
    status: (message) => write(statusNode, message),
    alert: (message) => write(alertNode, message),
    clear: () => {
      if (statusNode) statusNode.textContent = '';
      if (alertNode) alertNode.textContent = '';
    }
  };
}

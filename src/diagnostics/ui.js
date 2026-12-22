import { getSpeechRecognitionCtor, runDiagnostics } from './probe.js';
import { buildReportText, chunkText, formatStatusUk } from './report.js';

function el(doc, tag, props = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'className') {
      node.className = value;
    } else if (key === 'dataset') {
      for (const [dk, dv] of Object.entries(value)) {
        node.dataset[dk] = dv;
      }
    } else {
      node.setAttribute(key, value);
    }
  }
  if (text !== '') {
    node.textContent = text;
  }
  return node;
}

function createBadge(doc, label, tone = 'neutral') {
  return el(doc, 'span', { className: `badge badge-${tone}` }, label);
}

function statusToTone(status) {
  if (status === 'available') return 'ok';
  if (status === 'downloadable' || status === 'downloading' || status === 'possible') return 'warn';
  if (status === 'unavailable' || status === 'error') return 'bad';
  return 'neutral';
}

/**
 * Безпечно оновлює ARIA live-регіон (очищення + мікрозатримка гарантує повторне оголошення).
 */
export function announceLive(node, message, doc = globalThis.document) {
  if (!node || !doc) return;
  node.textContent = '';
  const setText = () => {
    node.textContent = message;
  };
  if (typeof doc.defaultView?.queueMicrotask === 'function') {
    doc.defaultView.queueMicrotask(setText);
  } else {
    setText();
  }
}

/**
 * Озвучує текст фрагментами <= 200 символів (FR-83) або через live-регіон у режимі скринрідера (FR-81).
 */
export function createSpeaker({ win, statusNode, alertNode, feedbackNode, isScreenReaderMode }) {
  let speechToken = 0;

  function stop() {
    speechToken += 1;
    if (win?.speechSynthesis && typeof win.speechSynthesis.cancel === 'function') {
      try {
        win.speechSynthesis.cancel();
      } catch {
        // ignore cancel errors in constrained browsers
      }
    }
  }

  function speak(text, { isError = false } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return { spoken: false, chunks: [] };

    if (feedbackNode) {
      feedbackNode.textContent = clean;
    }

    const liveTarget = isError ? alertNode : statusNode;
    announceLive(liveTarget, clean, win?.document);

    if (isScreenReaderMode()) {
      stop();
      return { spoken: false, mode: 'screen-reader', chunks: [] };
    }

    const synth = win?.speechSynthesis;
    const UtteranceCtor = win?.SpeechSynthesisUtterance;
    if (!synth || typeof synth.speak !== 'function' || typeof UtteranceCtor !== 'function') {
      return { spoken: false, mode: 'unavailable', chunks: [] };
    }

    stop();
    const currentToken = speechToken;
    const chunks = chunkText(clean, 200);

    const speakNext = (index) => {
      if (currentToken !== speechToken || index >= chunks.length) return;
      const utterance = new UtteranceCtor(chunks[index]);
      utterance.lang = 'uk-UA';
      utterance.onend = () => speakNext(index + 1);
      utterance.onerror = () => {
        // Не застрягаємо на помилці одного фрагмента
      };
      synth.speak(utterance);
    };

    speakNext(0);
    return { spoken: true, mode: 'speech-synthesis', chunks };
  }

  return { speak, stop };
}

function renderWebSpeech(doc, container, webSpeech) {
  container.textContent = '';

  if (!webSpeech.available) {
    container.appendChild(
      el(
        doc,
        'p',
        { className: 'callout callout-warn' },
        'Web Speech API (SpeechRecognition) недоступний у цьому браузері. В основному застосунку буде доступне текстове поле пошуку.'
      )
    );
    return;
  }

  const metaList = el(doc, 'ul', { className: 'meta-list' });
  const ctorItem = el(doc, 'li');
  ctorItem.append('Конструктор: ', el(doc, 'code', {}, webSpeech.ctorName));
  metaList.appendChild(ctorItem);

  const availItem = el(doc, 'li');
  availItem.append(
    'Метод available(): ',
    createBadge(
      doc,
      webSpeech.hasAvailableMethod ? 'підтримується' : 'відсутній',
      webSpeech.hasAvailableMethod ? 'ok' : 'neutral'
    )
  );
  metaList.appendChild(availItem);

  const trackItem = el(doc, 'li');
  trackItem.append(
    'audioTrack (start): ',
    createBadge(doc, formatStatusUk(webSpeech.audioTrack.status), statusToTone(webSpeech.audioTrack.status)),
    ` — ${webSpeech.audioTrack.detail}`
  );
  metaList.appendChild(trackItem);

  const phrasesItem = el(doc, 'li');
  phrasesItem.append(
    'phrases (підказки): ',
    createBadge(
      doc,
      webSpeech.phrases.supported ? 'знайдено API' : 'не знайдено',
      webSpeech.phrases.supported ? 'ok' : 'neutral'
    )
  );
  metaList.appendChild(phrasesItem);

  container.appendChild(metaList);

  const table = el(doc, 'table', { className: 'diag-table' });
  table.appendChild(el(doc, 'caption', {}, 'Перевірка мов Web Speech API'));

  const thead = el(doc, 'thead');
  const headRow = el(doc, 'tr');
  for (const label of ['Мова', 'available({ langs })', 'available({ langs, processLocally: true })']) {
    headRow.appendChild(el(doc, 'th', { scope: 'col' }, label));
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el(doc, 'tbody');
  for (const item of webSpeech.languages) {
    const tr = el(doc, 'tr');
    tr.appendChild(el(doc, 'th', { scope: 'row' }, item.lang));

    const tdDefault = el(doc, 'td');
    tdDefault.appendChild(
      createBadge(doc, formatStatusUk(item.remoteOrDefault.status), statusToTone(item.remoteOrDefault.status))
    );
    if (item.remoteOrDefault.error) {
      tdDefault.appendChild(el(doc, 'div', { className: 'error-detail' }, item.remoteOrDefault.error));
    }
    tr.appendChild(tdDefault);

    const tdLocal = el(doc, 'td');
    tdLocal.appendChild(
      createBadge(doc, formatStatusUk(item.processLocally.status), statusToTone(item.processLocally.status))
    );
    if (item.processLocally.error) {
      tdLocal.appendChild(el(doc, 'div', { className: 'error-detail' }, item.processLocally.error));
    }
    tr.appendChild(tdLocal);

    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}

function renderSpeechSynthesis(doc, container, tts) {
  container.textContent = '';

  if (!tts.available) {
    container.appendChild(
      el(doc, 'p', { className: 'callout callout-bad' }, 'speechSynthesis недоступний у цьому браузері.')
    );
    return;
  }

  container.appendChild(
    el(doc, 'p', {}, `Усього голосів у браузері: ${tts.totalVoices}.`)
  );

  const table = el(doc, 'table', { className: 'diag-table' });
  table.appendChild(el(doc, 'caption', {}, 'Голоси speechSynthesis для uk, ru, en'));

  const thead = el(doc, 'thead');
  const headRow = el(doc, 'tr');
  for (const label of ['Мова', 'Кількість', 'Голоси (назва / локальний)']) {
    headRow.appendChild(el(doc, 'th', { scope: 'col' }, label));
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el(doc, 'tbody');
  const labels = {
    uk: 'Українська (uk)',
    ru: 'Російська (ru)',
    en: 'Англійська (en)'
  };

  for (const key of ['uk', 'ru', 'en']) {
    const list = tts.byLang[key];
    const tr = el(doc, 'tr');
    tr.appendChild(el(doc, 'th', { scope: 'row' }, labels[key]));
    tr.appendChild(el(doc, 'td', {}, String(list.length)));

    const tdVoices = el(doc, 'td');
    if (list.length === 0) {
      tdVoices.appendChild(createBadge(doc, 'голосів не знайдено', 'warn'));
    } else {
      const ul = el(doc, 'ul', { className: 'voice-list' });
      for (const voice of list.slice(0, 8)) {
        const typeLabel = voice.localService ? 'локальний' : 'мережевий/системний';
        ul.appendChild(el(doc, 'li', {}, `${voice.name} (${voice.lang}) — ${typeLabel}`));
      }
      if (list.length > 8) {
        ul.appendChild(el(doc, 'li', {}, `… та ще ${list.length - 8}`));
      }
      tdVoices.appendChild(ul);
    }
    tr.appendChild(tdVoices);
    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  container.appendChild(table);
}

function renderWebGPU(doc, container, webGPU, env) {
  container.textContent = '';

  const ul = el(doc, 'ul', { className: 'meta-list' });

  const gpuLi = el(doc, 'li');
  const gpuLabel = !webGPU.available
    ? 'недоступний'
    : webGPU.adapterAvailable
      ? 'доступний (адаптер знайдено)'
      : 'API є, адаптера немає';
  const gpuTone = webGPU.adapterAvailable ? 'ok' : webGPU.available ? 'warn' : 'neutral';
  gpuLi.append('WebGPU: ', createBadge(doc, gpuLabel, gpuTone));
  if (webGPU.adapterInfo?.vendor || webGPU.adapterInfo?.architecture) {
    const info = [webGPU.adapterInfo.vendor, webGPU.adapterInfo.architecture, webGPU.adapterInfo.device]
      .filter(Boolean)
      .join(' / ');
    gpuLi.append(` (${info})`);
  }
  if (webGPU.error) {
    gpuLi.appendChild(el(doc, 'div', { className: 'error-detail' }, webGPU.error));
  }
  ul.appendChild(gpuLi);

  const items = [
    ['AudioContext', env.audioContext ? 'доступний' : 'недоступний', env.audioContext ? 'ok' : 'bad'],
    ['mediaDevices.getUserMedia', env.mediaDevices ? 'доступний' : 'недоступний', env.mediaDevices ? 'ok' : 'bad'],
    ['Service Worker', env.serviceWorker ? 'підтримується' : 'не підтримується', env.serviceWorker ? 'ok' : 'neutral'],
    ['localStorage', env.localStorage ? 'доступний' : 'недоступний', env.localStorage ? 'ok' : 'bad'],
    [
      'crossOriginIsolated (COOP/COEP)',
      env.crossOriginIsolated ? 'увімкнено' : 'вимкнено (очікувано за NFR-06)',
      env.crossOriginIsolated ? 'warn' : 'ok'
    ]
  ];

  for (const [label, value, tone] of items) {
    const li = el(doc, 'li');
    li.append(`${label}: `, createBadge(doc, value, tone));
    ul.appendChild(li);
  }

  const langsLi = el(doc, 'li');
  langsLi.append(`Мови браузера (navigator.languages): ${env.languages.join(', ') || 'не вказано'}`);
  ul.appendChild(langsLi);

  container.appendChild(ul);
}

/**
 * Ініціалізує сторінку діагностики етапу 0.
 */
export function initDiagnosticsUI(doc = document, win = window) {
  const statusNode = doc.getElementById('live-status');
  const alertNode = doc.getElementById('live-alert');
  const feedbackNode = doc.getElementById('ui-feedback');
  const summaryNode = doc.getElementById('report-summary');
  const webSpeechNode = doc.getElementById('webspeech-results');
  const ttsNode = doc.getElementById('tts-results');
  const webGPUNode = doc.getElementById('webgpu-results');
  const rawJsonNode = doc.getElementById('raw-json');
  const micResultNode = doc.getElementById('mic-probe-result');

  const btnSpeak = doc.getElementById('btn-speak-report');
  const btnStop = doc.getElementById('btn-stop-speech');
  const btnRerun = doc.getElementById('btn-rerun');
  const btnCopyJson = doc.getElementById('btn-copy-json');
  const optScreenReader = doc.getElementById('opt-screen-reader');
  const micButtons = [...doc.querySelectorAll('[data-probe-lang]')];

  let lastReport = null;
  let lastReportText = '';
  let activeRecognition = null;

  const speaker = createSpeaker({
    win,
    statusNode,
    alertNode,
    feedbackNode,
    isScreenReaderMode: () => Boolean(optScreenReader?.checked)
  });

  function stopActiveRecognition() {
    if (activeRecognition) {
      try {
        activeRecognition.abort();
      } catch {
        // ignore
      }
      activeRecognition = null;
    }
  }

  function updateMicButtons(enabled) {
    for (const btn of micButtons) {
      btn.disabled = !enabled;
    }
  }

  async function executeDiagnostics({ announce = true } = {}) {
    if (summaryNode) {
      summaryNode.textContent = 'Виконується перевірка можливостей браузера…';
    }
    const report = await runDiagnostics(win);
    lastReport = report;
    lastReportText = buildReportText(report);

    if (summaryNode) summaryNode.textContent = lastReportText;
    if (webSpeechNode) renderWebSpeech(doc, webSpeechNode, report.webSpeech);
    if (ttsNode) renderSpeechSynthesis(doc, ttsNode, report.speechSynthesis);
    if (webGPUNode) renderWebGPU(doc, webGPUNode, report.webGPU, report.environment);
    if (rawJsonNode) rawJsonNode.textContent = JSON.stringify(report, null, 2);

    updateMicButtons(report.webSpeech.available);

    if (announce) {
      announceLive(statusNode, lastReportText, doc);
    }
    return report;
  }

  function startMicProbe(lang) {
    const { ctor } = getSpeechRecognitionCtor(win);
    if (!ctor) {
      speaker.speak('Web Speech API недоступний у цьому браузері.', { isError: true });
      return;
    }

    stopActiveRecognition();
    speaker.stop();

    const recognition = new ctor();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    activeRecognition = recognition;

    const finishMessage = (msg, isError = false) => {
      if (micResultNode) micResultNode.textContent = msg;
      speaker.speak(msg, { isError });
      activeRecognition = null;
    };

    const timer = win.setTimeout(() => {
      if (activeRecognition === recognition) {
        stopActiveRecognition();
        finishMessage(`Тайм-аут слухання для ${lang} (8 секунд).`);
      }
    }, 8000);

    recognition.onresult = (event) => {
      win.clearTimeout(timer);
      const count = event?.results?.[0]?.length || 0;
      // Не логуємо і не зберігаємо текст запиту (правило приватності №5)
      finishMessage(`Розпізнавання для ${lang} спрацювало. Отримано альтернатив: ${count}.`);
    };

    recognition.onerror = (event) => {
      win.clearTimeout(timer);
      const code = event?.error || 'unknown';
      finishMessage(`Помилка розпізнавання для ${lang}: ${code}.`, true);
    };

    recognition.onend = () => {
      win.clearTimeout(timer);
      if (activeRecognition === recognition) {
        activeRecognition = null;
      }
    };

    try {
      if (micResultNode) {
        micResultNode.textContent = `Слухаю (${lang})… Скажіть коротку фразу або натисніть Escape.`;
      }
      announceLive(statusNode, `Слухаю для мови ${lang}.`, doc);
      recognition.start();
    } catch (err) {
      win.clearTimeout(timer);
      finishMessage(`Не вдалося запустити мікрофон для ${lang}: ${err?.message || err}`, true);
    }
  }

  btnSpeak?.addEventListener('click', () => {
    if (!lastReportText) {
      speaker.speak('Звіт ще формується. Зачекайте, будь ласка.');
      return;
    }
    speaker.speak(lastReportText);
  });

  btnStop?.addEventListener('click', () => {
    speaker.stop();
    stopActiveRecognition();
    announceLive(statusNode, 'Озвучення зупинено.', doc);
    if (feedbackNode) feedbackNode.textContent = 'Озвучення зупинено.';
  });

  btnRerun?.addEventListener('click', () => {
    executeDiagnostics({ announce: true });
  });

  btnCopyJson?.addEventListener('click', async () => {
    if (!lastReport) return;
    const json = JSON.stringify(lastReport, null, 2);
    try {
      await win.navigator.clipboard.writeText(json);
      speaker.speak('JSON-звіт скопійовано в буфер обміну.');
    } catch {
      speaker.speak('Не вдалося скопіювати автоматично. Відкрийте розділ технічного JSON-звіту нижче.', {
        isError: true
      });
    }
  });

  optScreenReader?.addEventListener('change', () => {
    if (optScreenReader.checked) {
      speaker.stop();
      announceLive(statusNode, 'Режим через скринрідер увімкнено. Власний синтез мовлення вимкнено.', doc);
      if (feedbackNode) feedbackNode.textContent = 'Режим через скринрідер увімкнено.';
    } else {
      speaker.speak('Режим через скринрідер вимкнено. Власний синтез мовлення увімкнено.');
    }
  });

  for (const btn of micButtons) {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.probeLang;
      if (lang) startMicProbe(lang);
    });
  }

  // FR-02: Escape зупиняє мовлення й слухання; ігнорує поля вводу. Немає гарячих клавіш на літери.
  win.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const target = event.target;
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
      return;
    }
    speaker.stop();
    stopActiveRecognition();
    announceLive(statusNode, 'Озвучення зупинено.', doc);
    if (feedbackNode) feedbackNode.textContent = 'Озвучення зупинено.';
  });

  const ready = executeDiagnostics({ announce: true });

  return {
    ready,
    rerun: () => executeDiagnostics({ announce: true }),
    getLastReport: () => lastReport,
    stop: () => {
      speaker.stop();
      stopActiveRecognition();
    }
  };
}

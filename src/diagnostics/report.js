const STATUS_LABELS_UK = {
  available: 'доступно',
  downloadable: 'можна завантажити',
  downloading: 'завантажується',
  unavailable: 'недоступно',
  'api-missing': 'метод available() відсутній',
  error: 'помилка перевірки',
  possible: 'можливо підтримується (потрібен практичний тест)',
  unknown: 'невідомо (потрібен практичний тест)'
};

export function formatStatusUk(status) {
  return STATUS_LABELS_UK[status] || String(status);
}

/**
 * Розбиває текст на фрагменти не довші за maxLength (FR-83: до 200 символів).
 * Намагається різати по межах речень або слів.
 */
export function chunkText(text, maxLength = 200) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLength) return [clean];

  const chunks = [];
  let remaining = clean;

  while (remaining.length > maxLength) {
    const slice = remaining.slice(0, maxLength);
    let cut = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('; '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
    if (cut > Math.floor(maxLength * 0.4)) {
      cut += 1; // залишаємо розділовий знак у поточному фрагменті
    } else {
      cut = slice.lastIndexOf(' ');
      if (cut <= 0) {
        cut = maxLength;
      }
    }

    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks;
}

/**
 * Формує зрозумілий текстовий звіт українською мовою для екрану та озвучення.
 */
export function buildReportText(report) {
  const parts = ['Звіт діагностики VoiceTube UA, етап нуль.'];

  // Web Speech
  if (!report.webSpeech.available) {
    parts.push('Web Speech API недоступний у цьому браузері. Для пошуку знадобиться текстове поле.');
  } else {
    parts.push(`Web Speech API знайдено (${report.webSpeech.ctorName}).`);
    if (report.webSpeech.hasAvailableMethod) {
      const localStatuses = report.webSpeech.languages
        .map((item) => `${item.lang}: ${formatStatusUk(item.processLocally.status)}`)
        .join('; ');
      parts.push(`Локальне розпізнавання processLocally: ${localStatuses}.`);
    } else {
      parts.push(
        'Метод available() відсутній. Не можна підтвердити локальне розпізнавання; аудіо може обробляти сервіс браузера.'
      );
    }

    if (report.webSpeech.audioTrack.status === 'possible') {
      parts.push('Параметр audioTrack у start можливо підтримується, потрібен практичний тест.');
    } else {
      parts.push('Підтримку audioTrack пасивно визначити неможливо.');
    }
  }

  // speechSynthesis
  if (!report.speechSynthesis.available) {
    parts.push('Синтез мовлення speechSynthesis недоступний.');
  } else {
    const uk = report.speechSynthesis.byLang.uk.length;
    const ru = report.speechSynthesis.byLang.ru.length;
    const en = report.speechSynthesis.byLang.en.length;
    parts.push(
      `Голоси speechSynthesis: усього ${report.speechSynthesis.totalVoices}. Українських: ${uk}, російських: ${ru}, англійських: ${en}.`
    );
  }

  // WebGPU
  if (!report.webGPU.available) {
    parts.push('WebGPU недоступний у цьому браузері.');
  } else if (report.webGPU.adapterAvailable) {
    parts.push('WebGPU доступний, адаптер знайдено.');
  } else {
    parts.push('WebGPU API є, але графічний адаптер не знайдено.');
  }

  return parts.join(' ');
}

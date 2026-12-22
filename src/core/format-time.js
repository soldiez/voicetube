function slavicPlural(n, one, few, many) {
  const abs = Math.abs(Math.round(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

/**
 * Повертає число з повним словом «секунда/секунди/секунд» (або ru/en).
 */
export function formatSecondsWord(seconds, lang = 'uk') {
  const n = Math.max(0, Math.round(Number(seconds) || 0));
  if (lang === 'en') {
    return `${n} ${n === 1 ? 'second' : 'seconds'}`;
  }
  if (lang === 'ru') {
    return `${n} ${slavicPlural(n, 'секунда', 'секунды', 'секунд')}`;
  }
  return `${n} ${slavicPlural(n, 'секунда', 'секунди', 'секунд')}`;
}

/**
 * Повертає число з повним словом «хвилина/хвилини/хвилин» (або ru/en).
 */
export function formatMinutesWord(minutes, lang = 'uk') {
  const n = Math.max(0, Math.round(Number(minutes) || 0));
  if (lang === 'en') {
    return `${n} ${n === 1 ? 'minute' : 'minutes'}`;
  }
  if (lang === 'ru') {
    return `${n} ${slavicPlural(n, 'минута', 'минуты', 'минут')}`;
  }
  return `${n} ${slavicPlural(n, 'хвилина', 'хвилини', 'хвилин')}`;
}

/**
 * Форматує тривалість або позицію відео повними словами без скорочень («с», «сек», «хв»).
 */
export function formatDuration(seconds, lang = 'uk') {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;

  if (m === 0) {
    return formatSecondsWord(s, lang);
  }
  if (s === 0) {
    return formatMinutesWord(m, lang);
  }
  return `${formatMinutesWord(m, lang)} ${formatSecondsWord(s, lang)}`;
}

/**
 * Форматує зсув перемотування для голосового фідбеку (напр. «вперед на 10 секунд», «назад на 60 секунд»).
 */
export function formatSeekDelta(deltaSeconds, lang = 'uk') {
  const abs = Math.abs(Math.round(Number(deltaSeconds) || 0));
  const isForward = Number(deltaSeconds) >= 0;
  const word = formatSecondsWord(abs, lang);

  if (lang === 'en') {
    return `${isForward ? 'forward' : 'back'} ${word}`;
  }
  if (lang === 'ru') {
    return `${isForward ? 'вперёд на' : 'назад на'} ${word}`;
  }
  return `${isForward ? 'вперед на' : 'назад на'} ${word}`;
}

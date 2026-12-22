export const translateTextPresenter = {
  formatHint:
    "Формат: /translate <текст на русском>\nНапример: /translate Привет, как дела?",

  translated(translation: string): string {
    return `🇬🇧 ${translation}`;
  },

  textMissing(): string {
    return `🤔 Не указан текст для перевода.\n${translateTextPresenter.formatHint}`;
  },

  textTooLong(): string {
    return `🤔 Слишком длинный текст: не больше 500 символов.\n${translateTextPresenter.formatHint}`;
  },

  notRussian(): string {
    return `🤔 Перевожу только с русского на английский.\n${translateTextPresenter.formatHint}`;
  },

  unavailable(): string {
    return "⚠️ Сервис переводов сейчас недоступен, попробуй позже.";
  },
};

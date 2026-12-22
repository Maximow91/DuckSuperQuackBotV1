type Conversion = {
  amount: number;
  base: string;
  quote: string;
  result: number;
  rate: number;
  date: string;
};

export const convertCurrencyPresenter = {
  resultDigits: 4,
  formatHint:
    "Формат: /convert <сумма> <из валюты> <в валюту>\nНапример: /convert 100 USD EUR",

  converted({ amount, base, quote, result, rate, date }: Conversion): string {
    const { formatExact, formatResult } = convertCurrencyPresenter;

    return [
      `💱 ${formatExact(amount)} ${base} = ${formatResult(result)} ${quote}`,
      `Курс на ${date}: 1 ${base} = ${formatExact(rate)} ${quote}`,
    ].join("\n");
  },

  invalidRequest(): string {
    return `🤔 Не понял запрос.\n${convertCurrencyPresenter.formatHint}`;
  },

  tooLarge(): string {
    return "Слишком большая сумма";
  },

  unknownCurrency({ base, quote }: { base: string; quote: string }): string {
    const currencies = base === quote ? base : `${base} или ${quote}`;
    return `❌ Не знаю такую валюту (${currencies}).\n${convertCurrencyPresenter.formatHint}`;
  },

  unavailable(): string {
    return "⚠️ Сервис курсов сейчас недоступен, попробуй позже.";
  },

  formatExact(value: number): string {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 20 }).format(
      value,
    );
  },

  formatResult(value: number): string {
    const { resultDigits } = convertCurrencyPresenter;
    const isTiny = value > 0 && value < 10 ** -resultDigits;
    const options: Intl.NumberFormatOptions = isTiny
      ? { maximumSignificantDigits: resultDigits }
      : { maximumFractionDigits: resultDigits };
    return new Intl.NumberFormat("en-US", options).format(value);
  },
};

type Joke =
  | { type: "single"; text: string }
  | { type: "twopart"; setup: string; delivery: string };

export const getJokePresenter = {
  formatHint:
    "Формат: /joke или /joke <категория>\nКатегории: Misc, Programming, Pun, Spooky, Christmas\nНапример: /joke programming",

  joke(joke: Joke): string {
    const text = joke.type === "twopart"
      ? `${joke.setup}\n\n${joke.delivery}`
      : joke.text;
    return `😄 ${text}`;
  },

  invalidRequest(): string {
    return `🤔 Не понял запрос.\n${getJokePresenter.formatHint}`;
  },

  notFound(category: string): string {
    return `❌ Не нашёл шуток в категории «${category}».\n${getJokePresenter.formatHint}`;
  },

  unavailable(): string {
    return "⚠️ Сервис шуток сейчас недоступен, попробуй позже.";
  },
};

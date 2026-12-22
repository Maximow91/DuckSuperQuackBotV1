import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { type Joke, jokeApiClient } from "../adapters/joke-api-client.ts";
import { getJokePresenter } from "../presentation/get-joke-presenter.ts";

export const getJokeUseCase = {
  categoryPattern: /^[a-z]+$/i,
  safeMode: true,

  async execute(
    { chatId, replyToMessageId, category }: {
      chatId: number;
      replyToMessageId: number | null;
      category: string | null;
    },
  ): Promise<void> {
    const text = await getJokeUseCase.getReply({ category });
    await telegramApiClient.sendMessage(chatId, text, replyToMessageId);
  },

  async getReply({ category }: { category: string | null }): Promise<string> {
    const { categoryPattern, safeMode } = getJokeUseCase;
    const hasCategory = category !== null && category !== undefined;

    if (
      hasCategory &&
      !(typeof category === "string" && categoryPattern.test(category))
    ) {
      return getJokePresenter.invalidRequest();
    }

    let joke: Joke | null;

    try {
      joke = await jokeApiClient.getJoke(
        hasCategory ? category : null,
        safeMode,
      );
    } catch (error) {
      console.error("getJoke:", (error as Error).message);
      return getJokePresenter.unavailable();
    }

    if (joke === null) {
      return hasCategory
        ? getJokePresenter.notFound(category)
        : getJokePresenter.unavailable();
    }

    return getJokePresenter.joke(joke);
  },
};

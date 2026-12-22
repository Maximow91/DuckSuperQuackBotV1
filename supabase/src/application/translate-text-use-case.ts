import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { workersAiClient } from "../adapters/workers-ai-client.ts";
import { translateTextPresenter } from "../presentation/translate-text-presenter.ts";

export const translateTextUseCase = {
  maxTextLength: 500,
  russianLetterPattern: /[а-яё]/iu,

  async execute(
    { chatId, replyToMessageId, text }: {
      chatId: number;
      replyToMessageId: number | null;
      text: string | null;
    },
  ): Promise<void> {
    const reply = await translateTextUseCase.getReply({ text });
    await telegramApiClient.sendMessage(chatId, reply, replyToMessageId);
  },

  async getReply({ text }: { text: string | null }): Promise<string> {
    const { maxTextLength, russianLetterPattern } = translateTextUseCase;
    const trimmed = typeof text === "string" ? text.trim() : "";

    if (!trimmed) {
      return translateTextPresenter.textMissing();
    }

    if ([...trimmed].length > maxTextLength) {
      return translateTextPresenter.textTooLong();
    }

    if (!russianLetterPattern.test(trimmed)) {
      return translateTextPresenter.notRussian();
    }

    let translation: string;

    try {
      translation = await workersAiClient.translate(trimmed);
    } catch (error) {
      console.error("translate:", (error as Error).message);
      return translateTextPresenter.unavailable();
    }

    return translateTextPresenter.translated(translation);
  },
};

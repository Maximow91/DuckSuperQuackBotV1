import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { startPresenter } from "../presentation/start-presenter.ts";

export const startUseCase = {
  async execute(
    { chatId, replyToMessageId, firstName }: {
      chatId: number;
      replyToMessageId: number | null;
      firstName: string | null;
    },
  ): Promise<void> {
    await telegramApiClient.sendMessage(
      chatId,
      startPresenter.greeting(firstName),
      replyToMessageId,
    );
  },
};

import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { unknownCommandPresenter } from "../presentation/unknown-command-presenter.ts";

export const unknownCommandUseCase = {
  async execute(
    { chatId, replyToMessageId }: {
      chatId: number;
      replyToMessageId: number | null;
    },
  ): Promise<void> {
    await telegramApiClient.sendMessage(
      chatId,
      unknownCommandPresenter.commandList(),
      replyToMessageId,
    );
  },
};

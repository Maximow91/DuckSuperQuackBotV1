import { duckApiClient } from "../adapters/duck-api-client.ts";
import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { getDuckPhotoPresenter } from "../presentation/get-duck-photo-presenter.ts";

export const getDuckPhotoUseCase = {
  async execute(
    { chatId, replyToMessageId }: {
      chatId: number;
      replyToMessageId: number | null;
    },
  ): Promise<void> {
    try {
      const photoUrl = await duckApiClient.getRandomPhotoUrl();
      await telegramApiClient.sendPhoto(
        chatId,
        photoUrl,
        getDuckPhotoPresenter.caption(),
        replyToMessageId,
      );
    } catch (error) {
      console.error("getDuckPhoto:", (error as Error).message);
      await telegramApiClient.sendMessage(
        chatId,
        getDuckPhotoPresenter.unavailable(),
        replyToMessageId,
      );
    }
  },
};

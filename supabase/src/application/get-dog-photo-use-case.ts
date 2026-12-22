import { dogApiClient } from "../adapters/dog-api-client.ts";
import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { getDogPhotoPresenter } from "../presentation/get-dog-photo-presenter.ts";

export const getDogPhotoUseCase = {
  async execute(
    { chatId, replyToMessageId }: {
      chatId: number;
      replyToMessageId: number | null;
    },
  ): Promise<void> {
    let photoUrl: string;

    try {
      photoUrl = await dogApiClient.getRandomPhotoUrl();
    } catch (error) {
      console.error("getDogPhoto:", (error as Error).message);
      await telegramApiClient.sendMessage(
        chatId,
        getDogPhotoPresenter.unavailable(),
        replyToMessageId,
      );
      return;
    }

    try {
      await telegramApiClient.sendPhoto(
        chatId,
        photoUrl,
        null,
        replyToMessageId,
      );
    } catch (error) {
      console.error("getDogPhoto:", (error as Error).message);
      await telegramApiClient.sendMessage(
        chatId,
        getDogPhotoPresenter.photoNotSent(),
        replyToMessageId,
      );
    }
  },
};

import { config } from "../config.ts";

export type TelegramResponse = {
  ok: boolean;
  result?: unknown;
  description?: string;
};

export const telegramApiClient = {
  baseUrl: `https://api.telegram.org/bot${config.telegramToken}`,
  timeoutMs: 10000,

  async getUpdates(offset: number): Promise<unknown> {
    const response = await fetch(
      `${this.baseUrl}/getUpdates?offset=${offset}`,
      {
        signal: AbortSignal.timeout(this.timeoutMs),
      },
    );
    const data = await response.json();
    return data.result;
  },

  async sendMessage(
    chatId: number,
    text: string,
    replyToMessageId: number | null = null,
  ): Promise<void> {
    await fetch(`${this.baseUrl}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_parameters: this.replyParameters(replyToMessageId),
      }),
    });
  },

  async sendPhoto(
    chatId: number,
    photoUrl: string,
    caption: string | null,
    replyToMessageId: number | null = null,
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}/sendPhoto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        chat_id: chatId,
        photo: photoUrl,
        caption: caption ?? undefined,
        reply_parameters: this.replyParameters(replyToMessageId),
      }),
    });

    if (!response.ok) {
      throw new Error(`Telegram sendPhoto: status ${response.status}`);
    }
  },

  replyParameters(
    replyToMessageId: number | null,
  ): { message_id: number } | undefined {
    return replyToMessageId === null
      ? undefined
      : { message_id: replyToMessageId };
  },

  async setWebhook(webhookUrl: string): Promise<TelegramResponse> {
    const response = await fetch(`${this.baseUrl}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: config.webhookSecret,
      }),
    });
    return response.json();
  },
};

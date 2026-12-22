import {
  type ExchangeRate,
  frankfurterApiClient,
} from "../adapters/frankfurter-api-client.ts";
import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { convertCurrencyPresenter } from "../presentation/convert-currency-presenter.ts";

type ConvertCurrencyRequest = {
  amount: number | null;
  fromCurrency: string | null;
  toCurrency: string | null;
};

export const convertCurrencyUseCase = {
  maxAmount: 1_000_000_000_000,

  async execute(
    { chatId, replyToMessageId, amount, fromCurrency, toCurrency }:
      & ConvertCurrencyRequest
      & {
        chatId: number;
        replyToMessageId: number | null;
      },
  ): Promise<void> {
    const text = await convertCurrencyUseCase.getReply({
      amount,
      fromCurrency,
      toCurrency,
    });
    await telegramApiClient.sendMessage(chatId, text, replyToMessageId);
  },

  async getReply(
    { amount, fromCurrency: base, toCurrency: quote }: ConvertCurrencyRequest,
  ): Promise<string> {
    if (
      amount === null || !Number.isFinite(amount) || amount <= 0 || !base ||
      !quote
    ) {
      return convertCurrencyPresenter.invalidRequest();
    }

    if (amount > convertCurrencyUseCase.maxAmount) {
      return convertCurrencyPresenter.tooLarge();
    }

    let exchange: ExchangeRate | null;

    try {
      exchange = await frankfurterApiClient.getRate(base, quote);
    } catch (error) {
      console.error("getRate:", (error as Error).message);
      return convertCurrencyPresenter.unavailable();
    }

    if (exchange === null) {
      return convertCurrencyPresenter.unknownCurrency({ base, quote });
    }

    return convertCurrencyPresenter.converted({
      amount,
      base,
      quote,
      result: amount * exchange.rate,
      rate: exchange.rate,
      date: exchange.date,
    });
  },
};

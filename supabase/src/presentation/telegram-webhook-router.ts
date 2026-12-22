import { startUseCase } from "../application/start-use-case.ts";
import { getWeatherUseCase } from "../application/get-weather-use-case.ts";
import { convertCurrencyUseCase } from "../application/convert-currency-use-case.ts";
import { getDuckPhotoUseCase } from "../application/get-duck-photo-use-case.ts";
import { getJokeUseCase } from "../application/get-joke-use-case.ts";
import { getDogPhotoUseCase } from "../application/get-dog-photo-use-case.ts";
import { translateTextUseCase } from "../application/translate-text-use-case.ts";
import { unknownCommandUseCase } from "../application/unknown-command-use-case.ts";

type TelegramMessage = {
  message_id: number;
  chat: { id: number; type: string };
  text?: string;
  from?: { first_name?: string };
  sender_chat?: unknown;
};

export type TelegramUpdate = {
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
};

export const telegramWebhookRouter = {
  async route(update: TelegramUpdate): Promise<void> {
    const message = update.message ?? update.edited_message;

    if (!message?.text) {
      if (update.message?.chat.type === "private") {
        await unknownCommandUseCase.execute({
          chatId: update.message.chat.id,
          replyToMessageId: null,
        });
      }

      return;
    }

    const chatId = message.chat.id;
    const replyToMessageId = parseReplyToMessageId(update);
    const { command, argument, rawArgument } = parseCommand(message.text);

    switch (command) {
      case "/start":
        await startUseCase.execute({
          chatId,
          replyToMessageId,
          firstName: parseFirstName(message),
        });
        break;
      case "/weather":
        await getWeatherUseCase.execute({
          chatId,
          replyToMessageId,
          city: parseCity(argument),
        });
        break;
      case "/convert":
        await convertCurrencyUseCase.execute({
          chatId,
          replyToMessageId,
          ...parseConvertArgument(argument),
        });
        break;
      case "/duck":
        await getDuckPhotoUseCase.execute({ chatId, replyToMessageId });
        break;
      case "/joke":
        await getJokeUseCase.execute({
          chatId,
          replyToMessageId,
          category: parseCategory(argument),
        });
        break;
      case "/dog":
        await getDogPhotoUseCase.execute({ chatId, replyToMessageId });
        break;
      case "/translate":
        await translateTextUseCase.execute({
          chatId,
          replyToMessageId,
          text: parseText(rawArgument),
        });
        break;
      default:
        await unknownCommandUseCase.execute({ chatId, replyToMessageId });
    }
  },
};

// id исправленного сообщения, чтобы ответить на него реплаем; null для нового сообщения.
function parseReplyToMessageId(update: TelegramUpdate): number | null {
  return update.message ? null : (update.edited_message?.message_id ?? null);
}

// Делит текст на команду (без @имя_бота, в нижнем регистре), аргумент с одиночными пробелами и аргумент как есть.
function parseCommand(
  text: string,
): { command: string; argument: string; rawArgument: string } {
  const trimmed = text.trim();
  const [firstWord] = trimmed.split(/\s+/);
  const command = firstWord.split("@")[0].toLowerCase();
  const rawArgument = trimmed.slice(firstWord.length).trim();
  const argument = rawArgument.replace(/\s+/g, " ");
  return { command, argument, rawArgument };
}

// Имя отправителя; null, если пишет группа или канал (sender_chat) или имени нет.
function parseFirstName(message: TelegramMessage): string | null {
  return message.sender_chat ? null : (message.from?.first_name ?? null);
}

// Город из аргумента /weather; null, если аргумента нет.
function parseCity(argument: string): string | null {
  return argument || null;
}

// Категория шутки из аргумента /joke как есть; null, если аргумента нет.
function parseCategory(argument: string): string | null {
  return argument || null;
}

// Текст для /translate как есть, с переносами строк; null, если текста нет.
function parseText(rawArgument: string): string | null {
  return rawArgument || null;
}

// Аргумент /convert: сумма, исходная и целевая валюты; лишние слова дают toCurrency: null.
function parseConvertArgument(
  argument: string,
): {
  amount: number | null;
  fromCurrency: string | null;
  toCurrency: string | null;
} {
  const [amountText, fromText, ...rest] = argument.split(" ");
  return {
    amount: parseAmount(amountText),
    fromCurrency: parseCurrency(fromText),
    toCurrency: parseCurrency(rest.join(" ")),
  };
}

// Сумма числом (12,5 → 12.5, знак разбирается); null, если это не число.
function parseAmount(text: string | undefined): number | null {
  if (text === undefined || !/^-?\d+([.,]\d+)?$/.test(text)) {
    return null;
  }

  return Number(text.replace(",", "."));
}

// Код валюты из трёх латинских букв в верхнем регистре; иначе null.
function parseCurrency(text: string | undefined): string | null {
  if (text === undefined || !/^[a-z]{3}$/i.test(text)) {
    return null;
  }

  return text.toUpperCase();
}

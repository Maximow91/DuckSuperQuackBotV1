import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import {
  type CurrentWeather,
  weatherApiClient,
} from "../adapters/weather-api-client.ts";
import { getWeatherPresenter } from "../presentation/get-weather-presenter.ts";

export const getWeatherUseCase = {
  language: "ru",
  maxCityLength: 100,

  async execute(
    { chatId, replyToMessageId, city }: {
      chatId: number;
      replyToMessageId: number | null;
      city: string | null;
    },
  ): Promise<void> {
    const text = await getWeatherUseCase.getReply({ city });
    await telegramApiClient.sendMessage(chatId, text, replyToMessageId);
  },

  async getReply({ city }: { city: string | null }): Promise<string> {
    const { language, maxCityLength } = getWeatherUseCase;

    if (!city) {
      return getWeatherPresenter.cityMissing();
    }

    if ([...city].length > maxCityLength) {
      return getWeatherPresenter.cityTooLong();
    }

    let weather: CurrentWeather | null;

    try {
      weather = await weatherApiClient.getCurrentWeather(city, language);
    } catch (error) {
      console.error("getCurrentWeather:", (error as Error).message);
      return getWeatherPresenter.unavailable();
    }

    if (weather === null) {
      return getWeatherPresenter.cityNotFound(city);
    }

    return getWeatherPresenter.currentWeather(weather);
  },
};

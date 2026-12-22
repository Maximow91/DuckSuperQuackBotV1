type Weather = {
  city: string;
  country: string;
  localTime: string;
  condition: string;
  temperature: number;
  feelsLike: number;
  windKph: number;
  humidity: number;
};

export const getWeatherPresenter = {
  formatHint: "Формат: /weather <город>\nНапример: /weather Минск",

  currentWeather(
    {
      city,
      country,
      localTime,
      condition,
      temperature,
      feelsLike,
      windKph,
      humidity,
    }: Weather,
  ): string {
    return [
      `🌤 ${city}, ${country} (${localTime})`,
      `${condition}, ${temperature}°C (ощущается как ${feelsLike}°C)`,
      `Ветер ${windKph} км/ч, влажность ${humidity}%`,
    ].join("\n");
  },

  cityMissing(): string {
    return `🤔 Не указан город.\n${getWeatherPresenter.formatHint}`;
  },

  cityTooLong(): string {
    return `🤔 Слишком длинное название города.\n${getWeatherPresenter.formatHint}`;
  },

  cityNotFound(city: string): string {
    return `❌ Не нашёл город «${city}».\n${getWeatherPresenter.formatHint}`;
  },

  unavailable(): string {
    return "⚠️ Сервис погоды сейчас недоступен, попробуй позже.";
  },
};

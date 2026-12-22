import { config } from "../config.ts";

export type CurrentWeather = {
  city: string;
  country: string;
  localTime: string;
  condition: string;
  temperature: number;
  feelsLike: number;
  windKph: number;
  humidity: number;
};

export const weatherApiClient = {
  baseUrl: "https://api.weatherapi.com/v1",
  timeoutMs: 5000,
  notFoundCode: 1006,

  async getCurrentWeather(
    city: string,
    language: string,
  ): Promise<CurrentWeather | null> {
    const params = new URLSearchParams({
      key: config.weatherApiKey,
      q: city,
      lang: language,
    });
    const response = await fetch(`${this.baseUrl}/current.json?${params}`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status === 400) {
      const { error } = await response.json();

      if (error?.code === this.notFoundCode) {
        return null;
      }
    }

    if (!response.ok) {
      throw new Error(`WeatherAPI: status ${response.status}`);
    }

    const { location, current } = await response.json();

    return {
      city: location.name,
      country: location.country,
      localTime: location.localtime,
      condition: current.condition.text,
      temperature: current.temp_c,
      feelsLike: current.feelslike_c,
      windKph: current.wind_kph,
      humidity: current.humidity,
    };
  },
};

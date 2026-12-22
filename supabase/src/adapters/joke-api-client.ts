export type Joke =
  | { category: string; type: "single"; text: string }
  | { category: string; type: "twopart"; setup: string; delivery: string };

export const jokeApiClient = {
  baseUrl: "https://v2.jokeapi.dev",
  timeoutMs: 5000,
  notFoundCode: 106,
  anyCategory: "Any",

  async getJoke(
    category: string | null,
    safeMode: boolean,
  ): Promise<Joke | null> {
    const path = encodeURIComponent(category ?? this.anyCategory);
    const query = safeMode ? "?safe-mode" : "";
    const response = await fetch(`${this.baseUrl}/joke/${path}${query}`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (response.status === 400) {
      const { code } = await response.json();

      if (code === this.notFoundCode) {
        return null;
      }
    }

    if (!response.ok) {
      throw new Error(`JokeAPI: status ${response.status}`);
    }

    const joke = await response.json();

    if (joke.error) {
      throw new Error(`JokeAPI: error code ${joke.code}`);
    }

    if (joke.type === "single" && typeof joke.joke === "string") {
      return { category: joke.category, type: "single", text: joke.joke };
    }

    if (
      joke.type === "twopart" && typeof joke.setup === "string" &&
      typeof joke.delivery === "string"
    ) {
      return {
        category: joke.category,
        type: "twopart",
        setup: joke.setup,
        delivery: joke.delivery,
      };
    }

    throw new Error(`JokeAPI: unexpected joke type ${joke.type}`);
  },
};

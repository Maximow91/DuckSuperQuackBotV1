export const duckApiClient = {
  baseUrl: "https://random-d.uk/api/v2",
  timeoutMs: 5000,

  async getRandomPhotoUrl(): Promise<string> {
    const response = await fetch(`${this.baseUrl}/random?type=jpg`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Duck API: status ${response.status}`);
    }

    const { url } = await response.json();
    return url;
  },
};

export const dogApiClient = {
  baseUrl: "https://dog.ceo/api",
  timeoutMs: 5000,

  async getRandomPhotoUrl(): Promise<string> {
    const response = await fetch(`${this.baseUrl}/breeds/image/random`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Dog CEO: status ${response.status}`);
    }

    const { status, message } = await response.json();

    if (
      status !== "success" || typeof message !== "string" ||
      !message.startsWith("https://")
    ) {
      throw new Error(`Dog CEO: unexpected response, status ${status}`);
    }

    return message;
  },
};

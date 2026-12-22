export const config = {
  telegramToken: Deno.env.get("TELEGRAM_TOKEN") ?? "",
  webhookSecret: Deno.env.get("WEBHOOK_SECRET") ?? "",
  weatherApiKey: Deno.env.get("WEATHER_API_KEY") ?? "",
  publicUrl: Deno.env.get("PUBLIC_URL") ?? "",
  cloudflareAccountId: Deno.env.get("CLOUDFLARE_ACCOUNT_ID") ?? "",
  cloudflareApiToken: Deno.env.get("CLOUDFLARE_API_TOKEN") ?? "",
  optionalFields: ["cloudflareAccountId", "cloudflareApiToken"],

  findMissing(): string[] {
    return Object.entries(config)
      .filter(([field, value]) =>
        typeof value === "string" &&
        !config.optionalFields.includes(field) &&
        !value.trim()
      )
      .map(([field]) =>
        field.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()
      );
  },
};

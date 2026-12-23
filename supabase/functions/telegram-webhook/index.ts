// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { config } from "../../src/config.ts";
import { telegramWebhookRouter } from "../../src/presentation/telegram-webhook-router.ts";

const missing = config.findMissing();

if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  console.error(
    "Locally: add them to supabase/functions/.env and restart functions serve. In the cloud: supabase secrets set, no redeploy needed.",
  );
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json(
      { message: "Method Not Allowed" },
      { status: 405, headers: { Allow: "POST" } },
    );
  }

  if (
    req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== config.webhookSecret
  ) {
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const update = await req.json();
    await telegramWebhookRouter.route(update);
  } catch (error) {
    console.error("webhook:", (error as Error).message);
  }

  return Response.json({});
}

export default {
  fetch: withSupabase({ auth: "none" }, handleRequest),
};

// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { config } from "../../src/config.ts";
import { telegramWebhookRouter } from "../../src/presentation/telegram-webhook-router.ts";
import { healthRouter } from "../../src/presentation/health-router.ts";

const webhookPath = "/telegram-webhook";
const healthPath = "/telegram-webhook/health";

const missing = config.findMissing();

if (missing.length > 0) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  console.error(
    "Set them with `supabase secrets set` and redeploy the function.",
  );
}

async function handleRequest(req: Request): Promise<Response> {
  const { pathname } = new URL(req.url);

  if (pathname.endsWith(healthPath)) {
    return healthRouter.handle(req);
  }

  if (pathname.endsWith(webhookPath)) {
    return await handleWebhook(req);
  }

  return Response.json({ message: "Not Found ☕", code: "404" }, {
    status: 404,
  });
}

async function handleWebhook(req: Request): Promise<Response> {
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

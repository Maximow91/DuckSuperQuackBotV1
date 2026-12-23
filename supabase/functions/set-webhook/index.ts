// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { config } from "../../src/config.ts";
import { telegramApiClient } from "../../src/adapters/telegram-api-client.ts";

const webhookPath = "/functions/v1/telegram-webhook";

async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json(
      { message: "Method Not Allowed" },
      { status: 405, headers: { Allow: "POST" } },
    );
  }

  const missing = config.findMissing();

  if (missing.length > 0) {
    console.error(`Missing environment variables: ${missing.join(", ")}`);
    return Response.json(
      {
        message:
          "Missing environment variables. Locally: add them to supabase/functions/.env and restart functions serve. In the cloud: supabase secrets set, no redeploy needed. Then call again.",
        missing,
      },
      { status: 500 },
    );
  }

  const webhookUrl = config.publicUrl + webhookPath;

  try {
    const result = await telegramApiClient.setWebhook(webhookUrl);
    console.log("setWebhook:", result);
    return Response.json({ webhookUrl, ...result });
  } catch (error) {
    const message = (error as Error).message;
    console.error(`setWebhook failed: ${message}`);
    return Response.json({ message: `setWebhook failed: ${message}` }, {
      status: 502,
    });
  }
}

export default {
  fetch: withSupabase({ auth: "none" }, handleRequest),
};

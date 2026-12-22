// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { healthRouter } from "../../src/presentation/health-router.ts";

export default {
  fetch: withSupabase(
    { auth: "none" },
    (req) => Promise.resolve(healthRouter.handle(req)),
  ),
};

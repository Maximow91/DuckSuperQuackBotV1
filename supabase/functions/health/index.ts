import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

function handleRequest(req: Request): Response {
  if (req.method !== "GET") {
    return Response.json(
      { message: "Method Not Allowed" },
      { status: 405, headers: { Allow: "GET" } },
    );
  }

  return Response.json({ status: "ok" });
}

export default {
  fetch: withSupabase(
    { auth: "none" },
    (req) => Promise.resolve(handleRequest(req)),
  ),
};

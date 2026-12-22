export const healthRouter = {
  handle(req: Request): Response {
    if (req.method !== "GET") {
      return Response.json(
        { message: "Method Not Allowed" },
        { status: 405, headers: { Allow: "GET" } },
      );
    }

    return Response.json({ status: "ok" });
  },
};

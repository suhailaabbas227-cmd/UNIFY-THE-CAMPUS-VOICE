import { getStore } from "@netlify/blobs";
import serverless from "serverless-http";
import server from "../../server.js";

const invoke = serverless(server);

export const config = { path: "/api/*" };

export default async function handler(request) {
  try {
    const url = new URL(request.url);
    const event = {
      httpMethod: request.method,
      path: url.pathname,
      headers: Object.fromEntries(request.headers),
      body: request.body ? await request.text() : undefined
    };
    const store = getStore({ name: "unify-workspace", consistency: "strong" });
    const result = await server.runWithPersistentState(store, () => invoke(event, {}), process.env.UNIFY_WORKSPACE_RESTORE);
    return new Response(result.body, { status: result.statusCode, headers: result.headers });
  } catch (error) {
    console.error("UNIFY storage request failed:", error.message);
    return Response.json({ error: "Workspace storage is temporarily unavailable. Try again shortly." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    });
  }
}

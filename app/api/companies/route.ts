import { directorySearch } from "../../../src/events/registration";

export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  try {
    return Response.json(await directorySearch(term), { headers });
  } catch {
    return Response.json([], { status: 503, headers });
  }
}

import { staffUser } from "../../../src/events/auth";
import { bannerImage } from "../../../src/staff/banner-media";
import { uploadedImagePath } from "../../../src/staff/banner";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uploadedImagePath.test("/banner-media/" + id)) return new Response("Image not found", { status: 404 });
  const published = await bannerImage(id);
  const data = published ?? (await staffUser() ? await bannerImage(id, true) : null);
  const privateCache = { "Cache-Control": "private, no-store" };
  if (!data) return new Response("Image not found", { status: 404, headers: privateCache });
  return new Response(data, { headers: {
    ...privateCache, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff",
  } });
}

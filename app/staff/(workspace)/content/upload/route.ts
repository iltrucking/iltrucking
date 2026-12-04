import { staffUser } from "../../../../../src/events/auth";
import { maxBannerUpload, uploadBannerImage } from "../../../../../src/staff/banner-media";
import { disableStaffCache } from "../../../../../src/staff/guard";

export const dynamic = "force-dynamic";

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || (site && site !== "same-origin")) return false;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host") || url.host;
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() || url.protocol.slice(0, -1);
  return origin === protocol + "://" + host;
}

export async function POST(request: Request) {
  const user = await staffUser();
  if (!user || !sameOrigin(request)) {
    return Response.json({ error: "Staff access required." }, { status: 403, headers: disableStaffCache });
  }
  if (Number(request.headers.get("content-length")) > maxBannerUpload + 10_000) {
    return Response.json({ error: "Choose an image under 2 MB." }, { status: 413, headers: disableStaffCache });
  }
  try {
    const file = (await request.formData()).get("image");
    if (!(file instanceof File) || file.size > maxBannerUpload) {
      return Response.json({ error: "Choose an image under 2 MB." }, { status: 400, headers: disableStaffCache });
    }
    return Response.json({ src: await uploadBannerImage(file, user.id) }, { headers: disableStaffCache });
  } catch {
    return Response.json({ error: "The image couldn’t be uploaded. Choose a PNG, JPEG, or WebP under 2 MB." }, {
      status: 422, headers: disableStaffCache,
    });
  }
}

import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { database, databaseConfigured } from "../database";
import { announcementPath, uploadedImagePath } from "./banner";

export const maxBannerUpload = 2_000_000;
const supported = new Set(["jpeg", "png", "webp"]);

export async function uploadBannerImage(file: File, actor: string) {
  if (!file.size || file.size > maxBannerUpload) throw new Error("Invalid image size");
  const input = Buffer.from(await file.arrayBuffer());
  const isPng = input.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff;
  const isWebp = input.toString("ascii", 0, 4) === "RIFF" && input.toString("ascii", 8, 12) === "WEBP";
  if (!isPng && !isJpeg && !isWebp) throw new Error("Invalid image format");
  const image = sharp(input, { limitInputPixels: 16_000_000, failOn: "warning" });
  const { format, pages } = await image.metadata();
  if (!format || !supported.has(format) || (pages ?? 1) !== 1) throw new Error("Invalid image format");
  const bytes = await image.rotate().resize(1600, 900, { fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
  if (bytes.length > 1_500_000) throw new Error("Invalid processed image size");
  const id = createHash("sha256").update(bytes).digest("hex");
  const sql = database();
  await sql.query("insert into public.ita_banner_media (id,payload,created_by) values ($1,decode($2,'base64'),$3) on conflict do nothing",
    [id, bytes.toString("base64"), actor]);
  return "/banner-media/" + id;
}

export async function bannerImageAvailable(path: string) {
  const id = uploadedImagePath.exec(path)?.[1];
  if (!id) return true;
  const rows = await database().query("select id from public.ita_banner_media where id=$1", [id]);
  return rows.length === 1;
}

export async function bannerImage(id: string, staff = false) {
  if (!uploadedImagePath.test("/banner-media/" + id) || !databaseConfigured()) return null;
  const rows = await database().query(
    "select encode(m.payload,'base64') as payload from public.ita_banner_media m where m.id=$1 and " +
    "($2::boolean or exists (select 1 from public.ita_content_pages where path=$3 and published->>'imageSrc'=$4))",
    [id, staff, announcementPath, "/banner-media/" + id],
  );
  return rows[0]?.payload ? Uint8Array.from(Buffer.from(rows[0].payload, "base64")) : null;
}

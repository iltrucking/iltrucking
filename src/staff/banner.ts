import { load } from "cheerio";
import { text } from "./fields.ts";

export const announcementPath = "@site/announcement";
export const announcementRow = '.fl-row[data-node="3snc9vxpmhye"]';
const imageSelector = '[data-node="apdcj3fwt279"] img';
const textSelector = '[data-node="ocgv7l6a5xyb"] .fl-rich-text strong';
const buttonSelector = '[data-node="krtao3helmd8"] a.fl-button';
export const uploadedImagePath = /^\/banner-media\/([a-f0-9]{64})$/;

export type Banner = {
  imageSrc: string;
  imageAlt: string;
  message: string;
  buttonText: string;
  buttonHref: string;
};

export function validSiteLink(value: string) {
  if (value.length > 2000 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("/") || value.startsWith("#")) return !value.startsWith("//");
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function bannerFromSnapshot(html: string) {
  const $ = load(html, { scriptingEnabled: false });
  const row = $(announcementRow);
  const image = row.find(imageSelector).first();
  const message = row.find(textSelector).first();
  const button = row.find(buttonSelector).first();
  const label = button.find(".fl-button-text");
  if (!row.length || !image.length || !message.length || !label.length) return null;

  return {
    imageSrc: image.attr("src") ?? "",
    imageAlt: image.attr("alt") ?? "",
    message: message.text().trim(),
    buttonText: label.text().trim(),
    buttonHref: button.attr("href") ?? "",
  } satisfies Banner;
}

export function readBanner(form: FormData, imageAllowed: (image: string) => boolean): Banner {
  const imageSrc = text(form, "imageSrc", 512, true);
  const buttonHref = text(form, "buttonHref", 2000, true);
  if (!imageAllowed(imageSrc) || !validSiteLink(buttonHref)) throw new Error("Invalid banner image or button link");
  return {
    imageSrc,
    imageAlt: text(form, "imageAlt", 160, true),
    message: text(form, "message", 180, true),
    buttonText: text(form, "buttonText", 50, true),
    buttonHref,
  };
}

export function storedBanner(values: Record<string, string>): Banner | null {
  const { imageSrc, imageAlt, message, buttonText, buttonHref } = values;
  if (![imageSrc, imageAlt, message, buttonText, buttonHref].every((value) => typeof value === "string" && value.length)) return null;
  if (!validSiteLink(buttonHref) || (!imageSrc.startsWith("/legacy-assets/") && !uploadedImagePath.test(imageSrc))) return null;
  return { imageSrc, imageAlt, message, buttonText, buttonHref };
}

export function bannerElements($: ReturnType<typeof load>) {
  const row = $(announcementRow).first();
  const button = row.find(buttonSelector).first();
  return { row, image: row.find(imageSelector).first(), message: row.find(textSelector).first(), button, label: button.find(".fl-button-text").first() };
}

export function applyBanner($: ReturnType<typeof load>, banner: Banner) {
  const { row, image, message, button, label } = bannerElements($);
  if (!row.length || !image.length || !label.length || !message.length) return false;
  if (image.attr("src") !== banner.imageSrc) {
    image.attr("src", banner.imageSrc).removeAttr("srcset").removeAttr("data-srcset").removeAttr("data-lazy-srcset")
      .removeAttr("width").removeAttr("height");
    for (const key of ["data-src", "data-lazy-src"]) if (image.attr(key)) image.attr(key, banner.imageSrc);
    image.closest("picture").find("source").remove();
  }
  image.attr("alt", banner.imageAlt);
  message.text(banner.message);
  if (banner.message.includes("\n")) message.css("white-space", "pre-line");
  label.text(banner.buttonText);
  button.attr("href", banner.buttonHref);
  return true;
}

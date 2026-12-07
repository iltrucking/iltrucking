export const legacyCalendar = "https://members.iltrucking.org/event-calendar";
export const eventTimezone = "America/Chicago";

export type EventFields = {
  slug: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  venue: string;
  city: string;
  legacy_event_url: string | null;
  external_registration_url: string | null;
};
export type StaffEvent = EventFields & { id: string; revision: number; status: "draft" | "published"; seat_limit: number | null };

export function readEventFields(form: FormData): EventFields {
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const title = field("title");
  const slug = field("slug").toLowerCase();
  const description = field("description");
  const start = field("start_date");
  const end = field("end_date") || start;
  const startTime = field("start_time");
  const endTime = field("end_time");
  const venue = field("venue");
  const city = field("city");
  const dateIsValid = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const timeIsValid = (value: string) => !value || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!title || title.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100 ||
      description.length > 12000 || venue.length > 180 || city.length > 120 ||
      !dateIsValid(start) || !dateIsValid(end) || end < start || !timeIsValid(startTime) || !timeIsValid(endTime) ||
      (start === end && startTime && endTime && endTime <= startTime)) throw new Error("Invalid event fields");
  return {
    slug, title, description, venue, city, start_date: start, end_date: end,
    start_time: startTime || null, end_time: endTime || null,
    legacy_event_url: optionalEventUrl(field("legacy_event_url")),
    external_registration_url: optionalEventUrl(field("external_registration_url")),
  };
}

function optionalEventUrl(value: string) {
  if (!value) return null;
  const url = new URL(value);
  if (value.length > 2000 || url.href.length > 2000 || url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Invalid event URL");
  }
  return url.href;
}

export function registrationHref(event: Pick<EventFields, "slug" | "external_registration_url">) {
  return event.external_registration_url ?? "/events/" + event.slug + "/register";
}

const calendarDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const calendarTime = new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: "UTC" });

export function eventDate(event: Pick<EventFields, "start_date" | "end_date" | "start_time" | "end_time">) {
  const start = calendarDate.format(new Date(event.start_date));
  const end = calendarDate.format(new Date(event.end_date));
  const time = (clock: string) => calendarTime.format(new Date("2000-01-01T" + clock + "Z"));
  if (start !== end) {
    return start + (event.start_time ? ", " + time(event.start_time) : "") + " – " + end +
      (event.end_time ? ", " + time(event.end_time) : "") + (event.start_time || event.end_time ? " CT" : "");
  }
  const hours = [event.start_time, event.end_time].filter((value) => value !== null).map(time);
  return start + (hours.length ? " · " + hours.join(" – ") + " CT" : "");
}

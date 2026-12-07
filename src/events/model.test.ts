import assert from "node:assert/strict";
import test from "node:test";
import { eventDate, readEventFields, registrationHref } from "./model.ts";

function eventForm(values: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    slug: "boxing-night-2027", title: "Boxing Night 2027", start_date: "2027-02-11",
    end_date: "2027-02-11", start_time: "17:00", end_time: "22:00", ...values,
  })) form.set(key, value);
  return form;
}

test("preserves Central clock times and allows date-only multiday events", () => {
  const boxing = readEventFields(eventForm());
  assert.equal(eventDate(boxing), "February 11, 2027 · 5:00 PM – 10:00 PM CT");
  const conference = readEventFields(eventForm({
    start_date: "2027-04-06", end_date: "2027-04-07", start_time: "", end_time: "",
  }));
  assert.equal(conference.start_time, null);
  assert.equal(eventDate(conference), "April 6, 2027 – April 7, 2027");
});

test("rejects impossible dates, reversed times, malformed slugs, and unsafe URLs", () => {
  const invalidFields: Record<string, string>[] = [
    { start_date: "2027-02-30" },
    { end_time: "16:00" },
    { slug: "../staff" },
    { legacy_event_url: "javascript:alert(1)" },
    { legacy_event_url: "https://name:pass@example.com/" },
    { external_registration_url: "javascript:alert(1)" },
    { external_registration_url: "http://example.com/register" },
    { external_registration_url: "https://name:pass@example.com/register" },
    { external_registration_url: "//example.com/register" },
  ];
  for (const fields of invalidFields) assert.throws(() => readEventFields(eventForm(fields)));
});

test("uses the explicit external registration link and falls back to ITA registration when cleared", () => {
  const legacy_event_url = "https://members.iltrucking.org/event-calendar/Details/boxing-night-2027-1967483";
  const external = "https://example.com/boxing-night/signup?source=ita";
  const linked = readEventFields(eventForm({ legacy_event_url, external_registration_url: " " + external + " " }));
  assert.equal(linked.legacy_event_url, legacy_event_url);
  assert.equal(registrationHref(linked), external);
  const blank = readEventFields(eventForm({ legacy_event_url, external_registration_url: " " }));
  assert.equal(blank.external_registration_url, null);
  assert.equal(registrationHref(blank), "/events/boxing-night-2027/register");
});

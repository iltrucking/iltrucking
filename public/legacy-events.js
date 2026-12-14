async function showPublishedEvents() {
  const target = document.querySelector("[data-ita-events]");
  const legacyWidget = target?.nextElementSibling;
  if (!target || !legacyWidget) return;

  try {
    const response = await fetch("/api/events", { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const events = await response.json();
    if (!Array.isArray(events) || !events.length) return;

    const list = document.createElement("ul");
    for (const event of events.slice(0, 15)) {
      if (typeof event.title !== "string" || typeof event.date !== "string" ||
          !/^\/events\/[a-z0-9-]+$/.test(event.href)) continue;
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = event.href;
      link.textContent = event.title;
      row.append(event.date + " · ", link);
      list.append(row);
    }
    if (!list.childElementCount) return;
    target.append(list);
    // Keep the external calendar visible while only some events use ITA registration.
    target.hidden = false;
  } catch {
    // The existing widget continues to show the GrowthZone event calendar.
  }
}

void showPublishedEvents();

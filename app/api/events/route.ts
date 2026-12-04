import { eventDate } from "../../../src/events/model";
import { upcomingEvents } from "../../../src/events/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const events = await upcomingEvents();
    return Response.json(events.map((event) => ({
      title: event.title,
      date: eventDate(event),
      href: "/events/" + event.slug,
    })), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ message: "The event calendar is temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

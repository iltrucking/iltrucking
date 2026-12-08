import Link from "next/link";
import { EventHero } from "./event-hero";

export default function EventNotFound() {
  return <>
    <EventHero title="Event not found" />
    <div className="ita-event-container ita-event-content">
      <Link className="ita-event-cta" href="/events">Back to the events calendar</Link>
    </div>
  </>;
}

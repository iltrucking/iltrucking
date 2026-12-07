import { notFound } from "next/navigation";
import { staffEvent } from "../../../../../src/events/storage";
import { isUuid } from "../../../../../src/staff/fields";
import { requireStaff } from "../../../../../src/staff/guard";
import { EventEditor } from "../editor";
import { EventHeader } from "../event-header";

export default async function EventDetails({ params, searchParams }: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireStaff();
  const [{ eventId }, { notice }] = await Promise.all([params, searchParams]);
  if (!isUuid(eventId)) notFound();
  const event = await staffEvent(eventId);
  if (!event) notFound();
  return <>
    <EventHeader event={event} section="details" />
    <EventEditor event={event} notice={notice} />
  </>;
}

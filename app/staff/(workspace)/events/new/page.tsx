import { requireStaff } from "../../../../../src/staff/guard";
import { Back, PageHeader } from "../../components";
import { EventEditor } from "../editor";

export default async function AddEvent({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireStaff();
  const { notice } = await searchParams;
  return <>
    <Back href="/staff/events">All events</Back>
    <PageHeader title="Add Event" />
    <EventEditor notice={notice} />
  </>;
}

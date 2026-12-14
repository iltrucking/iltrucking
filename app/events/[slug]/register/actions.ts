"use server";

import { registerPublicly } from "../../../../src/events/registration";
import { checkoutFields } from "../../../../src/events/checkout";
import { isUuid } from "../../../../src/staff/fields";

export type RegistrationState = { receipt?: Awaited<ReturnType<typeof registerPublicly>>; error?: string };

export async function submitRegistration(slug: string, request: string, _previous: RegistrationState, form: FormData): Promise<RegistrationState> {
  let fields;
  try {
    if (!isUuid(request)) throw new Error("Invalid request");
    fields = checkoutFields(form);
  } catch {
    return { error: "Check your company, location, email, quantities and guest names. Select at least one item." };
  }
  try {
    return { receipt: await registerPublicly(slug, request, fields) };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code === "P0001") return { error: "This selection exceeds the remaining seats or units. Reduce your quantities or refresh for availability." };
    if (code === "P0002" || code === "P0005") return { error: "Registration or pricing changed. Refresh the event page to review the latest options." };
    if (code === "P0003") return { error: "You entered more guest names than seats. Check the quantities and names." };
    if (code === "P0004") return { error: "This checkout has closed. Start a new registration from the event page." };
    return { error: "We couldn’t complete your registration. Please try again." };
  }
}

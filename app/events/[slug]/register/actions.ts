"use server";

import { publicRegistrationFields, registerPublicly } from "../../../../src/events/registration";
import { isUuid } from "../../../../src/staff/fields";

export type RegistrationState = { confirmed?: boolean; error?: string };

export async function submitRegistration(slug: string, request: string, _previous: RegistrationState, form: FormData): Promise<RegistrationState> {
  let fields;
  try {
    if (!isUuid(request)) throw new Error("Invalid request");
    fields = publicRegistrationFields(form);
  } catch {
    return { error: "Check your name, email address, registration type, and quantity." };
  }
  try {
    if (await registerPublicly(slug, request, fields)) return { confirmed: true };
    return { error: "Registration has changed or closed. Return to the event page for the latest registration options." };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code === "P0001") return { error: "The event or selected registration type has reached capacity." };
    if (code === "P0002") return { error: "That registration type is no longer available. Refresh the page for the latest options." };
    return { error: "We couldn’t complete your registration. Please try again." };
  }
}

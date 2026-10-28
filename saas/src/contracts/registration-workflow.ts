import { z } from "zod";

// Read-only account search is bounded and contains names/opaque selections, never contact or global Auth identifiers.
export const registrationAccountSearchSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(2, "Enter at least 2 characters of a first or last name.")
      .max(80),
    offset: z.number().int().min(0).max(5000).default(0),
  })
  .strict();
export type RegistrationAccount = {
  selectionId: string;
  displayName: string;
  nickname: string;
  state: string;
  country: string;
  participantId: string | null;
  participantName: string | null;
};

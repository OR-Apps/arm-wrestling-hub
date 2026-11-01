// Synthetic coordinates and venue text only. This builder never imports personal data or provider credentials.
export const clubInput = () => ({
  expectedRevision: 0,
  name: "Synthetic training club",
  description: "Local club fixture only.",
  city: "Fixture city",
  region: "Fixture region",
  country: "US",
  publicLocation: { latitude: 38.123456, longitude: -92.123456 },
  locationMode: "approximate" as "approximate" | "exact",
  confirmPublicVenue: false,
  venue: {
    address: "Private synthetic venue",
    location: { latitude: 38.166789, longitude: -92.188765 },
    instructions: "Private fixture arrival instructions",
  },
  practiceSchedule: "Wednesday evenings",
  timeZone: "America/Chicago",
  socials: {},
  welcomesBeginners: true,
  hasTable: true,
});

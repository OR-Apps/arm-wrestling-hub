import { redirect } from "next/navigation";

// Old catalog bookmarks lead to operational tournament discovery after sample-event retirement.
export default function RetiredSampleEvents() {
  redirect("/tournaments");
}

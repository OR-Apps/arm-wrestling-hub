import { redirect } from "next/navigation";
// Existing discovery links lead to the same public list for anonymous and signed-in visitors.
export default function Discover() {
  redirect("/tournaments?scope=browse");
}

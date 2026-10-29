import { notFound } from "next/navigation";

// Sample IDs never identify operational tournaments; retired detail links cannot expose tournament records.
export default function RetiredSampleEvent() {
  notFound();
}

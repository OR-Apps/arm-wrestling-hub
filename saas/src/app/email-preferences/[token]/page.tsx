import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { EmailOptout } from "@/components/promoter-editor";
export const dynamic = "force-dynamic";
// Opening an unsubscribe URL is read-only; the opaque capability can only stop one promoter's emails after confirmation.
export default async function EmailPreferences({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  return (
    <Shell title="Email preferences" eyebrow="YOU’RE IN CONTROL">
      <section className="card narrow">
        <h2>Stop this promoter’s email updates?</h2>
        <p>
          You can continue using your account and follow other promoters. Select
          the button to confirm.
        </p>
        <EmailOptout token={token} />
      </section>
    </Shell>
  );
}

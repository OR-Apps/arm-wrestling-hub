"use client";
import { useRouter } from "next/navigation";
import { DataForm, usePost, reasonField } from "./data-form";
import type { PublicPromoter } from "../contracts/promoters";

// Profile changes use an explicit revision; announcements use the shared idempotent request helper.
export function PromoterEditor({
  id,
  profile,
  administrator,
}: {
  id: string;
  profile?: PublicPromoter;
  administrator: boolean;
}) {
  const post = usePost(),
    router = useRouter();
  return (
    <DataForm
      label="Save promoter profile"
      fields={[
        {
          name: "slug",
          label: "Profile address",
          value: profile?.slug ?? "",
          maxLength: 100,
          readOnly: !!profile,
          hint: profile
            ? "This address stays the same so shared links keep working."
            : "Lowercase words separated by hyphens, for example ozark-mountain-arm-wrestling.",
        },
        {
          name: "contactName",
          label: "Public contact name",
          value: profile?.contact_name ?? "",
          required: false,
          maxLength: 150,
          hint: "Only enter a name you want displayed publicly.",
        },
        {
          name: "location",
          label: "Location",
          value: profile?.location ?? "",
          required: false,
          maxLength: 150,
        },
        {
          name: "description",
          label: "About this promoter",
          type: "textarea",
          value: profile?.description ?? "",
          required: false,
          maxLength: 2000,
        },
        ...(["website", "facebook", "instagram", "youtube"] as const).map(
          (key) => ({
            name: key,
            label:
              key === "youtube"
                ? "YouTube"
                : key[0].toUpperCase() + key.slice(1),
            type: "url",
            value: profile?.[key] ?? "",
            required: false,
            maxLength: 1000,
          }),
        ),
        {
          name: "listed",
          label: "List this profile publicly",
          type: "checkbox",
          value: profile?.listed ?? false,
        },
        ...(administrator ? [reasonField] : []),
      ]}
      onSubmit={async (values) => {
        const result = await post(`/api/v1/promoters/${id}/profile`, {
          ...values,
          expectedRevision: profile?.revision ?? 0,
        });
        router.push(String(result.redirect));
        router.refresh();
        return result;
      }}
    />
  );
}
export function PromoterPublisher({
  id,
  administrator,
}: {
  id: string;
  administrator: boolean;
}) {
  const post = usePost(),
    router = useRouter();
  return (
    <DataForm
      label="Publish update"
      fields={[
        {
          name: "kind",
          label: "Update type",
          options: [
            { value: "announcement", label: "Announcement" },
            { value: "event", label: "Community event" },
          ],
        },
        { name: "title", label: "Update title", maxLength: 150 },
        {
          name: "body",
          label: "Update message",
          type: "textarea",
          maxLength: 4000,
        },
        ...(administrator ? [reasonField] : []),
      ]}
      onSubmit={async (values) => {
        const result = await post(`/api/v1/promoters/${id}/updates`, values);
        router.refresh();
        return result;
      }}
    />
  );
}
export function EmailOptout({ token }: { token: string }) {
  const post = usePost();
  return (
    <DataForm
      fields={[]}
      label="Stop these email updates"
      onSubmit={() => post("/api/v1/promoters/unsubscribe", { token })}
    />
  );
}

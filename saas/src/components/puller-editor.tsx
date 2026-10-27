"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Camera, UserRound } from "lucide-react";
import { DataForm, usePost, type InputField } from "./data-form";
import { PullerPortrait } from "./puller-identity";
import {
  socialPlatforms,
  socialLabels,
  type PullerProfile,
} from "../domain/pullers";

// The client crops/re-encodes a small raster; the server independently bounds and sanitizes every upload again.
async function photoData(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG or WebP photograph smaller than 5 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 192;
    const c = canvas.getContext("2d");
    if (!c) throw Error("Your browser could not prepare this photograph.");
    const edge = Math.min(bitmap.width, bitmap.height);
    c.drawImage(
      bitmap,
      (bitmap.width - edge) / 2,
      (bitmap.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      192,
      192,
    );
    for (const quality of [0.82, 0.65, 0.45]) {
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (data.length <= 28000) return data;
    }
    throw Error("Choose a simpler photograph.");
  } finally {
    bitmap.close();
  }
}
export function PullerEditor({ profile }: { profile: PullerProfile }) {
  const router = useRouter(),
    post = usePost(),
    [photoPending, setPhotoPending] = useState(false),
    [photoMessage, setPhotoMessage] = useState(""),
    [acknowledgedRevision, setAcknowledgedRevision] = useState(
      profile.revision,
    );
  // A committed acknowledgement may arrive before the refreshed server component; keep subsequent photo/profile edits current.
  const revision = Math.max(profile.revision, acknowledgedRevision);
  const fields: InputField[] = [
    {
      name: "displayName",
      label: "Public name",
      value: profile.display_name,
      maxLength: 100,
    },
    {
      name: "nickname",
      label: "Nickname / tag name",
      value: profile.nickname,
      required: false,
      maxLength: 60,
    },
    {
      name: "state",
      label: "State / region",
      value: profile.state,
      required: false,
      maxLength: 80,
    },
    {
      name: "country",
      label: "Country code",
      value: profile.country,
      maxLength: 2,
      hint: "Two letters, for example US or CA.",
    },
    {
      name: "bio",
      label: "About your pulling",
      type: "textarea",
      value: profile.bio,
      required: false,
      maxLength: 1500,
    },
    ...socialPlatforms.map((key) => ({
      name: key,
      label: socialLabels[key] + " link",
      type: "url",
      value: profile.socials[key] ?? "",
      required: false,
      maxLength: 500,
    })),
    {
      name: "listed",
      label: "Publish my puller profile",
      type: "checkbox",
      value: profile.listed,
      hint: "Your public name, photograph, location, biography, social links and public tournament activity will be visible to everyone.",
    },
    {
      name: "acceptsChallenges",
      label: "Allow supermatch challenges",
      type: "checkbox",
      value: profile.accepts_challenges,
      hint: "Requires a published profile. Accepted challenges appear on both public profiles; no email is sent.",
    },
  ];
  async function photo(data: string | null) {
    setPhotoPending(true);
    setPhotoMessage("");
    try {
      const reply = await post("/api/v1/pullers/me/photo", {
        expectedRevision: revision,
        data,
      });
      if (typeof reply.revision === "number")
        setAcknowledgedRevision(reply.revision);
      setPhotoMessage(data ? "Photograph saved." : "Photograph removed.");
      router.refresh();
    } catch (e) {
      setPhotoMessage((e as Error).message);
    } finally {
      setPhotoPending(false);
    }
  }
  return (
    <section className="card puller-editor">
      <div className="puller-editor-intro">
        <PullerPortrait profile={profile} />
        <div>
          <h2>Make your profile yours.</h2>
          <p>
            Your story at the table. Keep account contact details private below.
          </p>
          <Link href={`/pullers/${profile.id}`} className="text-link">
            Preview my profile
          </Link>
        </div>
      </div>
      <div className="photo-editor">
        <label className="button">
          <Camera size={16} />
          {photoPending ? "Saving photograph…" : "Choose profile photograph"}
          <input
            aria-label="Profile photograph"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={photoPending}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                await photo(await photoData(f));
              } catch (error) {
                setPhotoMessage((error as Error).message);
              }
              e.target.value = "";
            }}
          />
        </label>
        {profile.has_photo && (
          <button
            className="button"
            disabled={photoPending}
            onClick={() => photo(null)}
          >
            Remove photograph
          </button>
        )}
        <p className="muted" role="status">
          {photoMessage ||
            "Square crop. JPG, PNG or WebP. Photo location metadata is removed."}
        </p>
      </div>
      <DataForm
        fields={fields}
        label="Save puller profile"
        onSubmit={async (values) => {
          const result = await post("/api/v1/pullers/me", {
            expectedRevision: revision,
            displayName: values.displayName,
            nickname: values.nickname,
            state: values.state,
            country: String(values.country).toUpperCase(),
            bio: values.bio,
            socials: Object.fromEntries(
              socialPlatforms.map((key) => [key, values[key]]),
            ),
            listed: values.listed,
            acceptsChallenges: values.acceptsChallenges,
          });
          if (typeof result.revision === "number")
            setAcknowledgedRevision(result.revision);
          router.refresh();
          return result;
        }}
      />
      <aside className="profile-privacy-note">
        <UserRound size={20} />
        <p>
          {profile.listed
            ? "Your profile is public."
            : "Your profile is private until you publish it."}{" "}
          Email, cell number, birth date and measured weight never appear here.
        </p>
      </aside>
    </section>
  );
}

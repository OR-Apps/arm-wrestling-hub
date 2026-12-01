"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import type { Tournament } from "../contracts/tournament-view";

type Share = {
  url: string;
  matrix: boolean[][];
  svg: string;
  tournament: Tournament;
};
// Encoding and downloads stay first-party. Opening the native share sheet leaves the recipient/channel to the user.
export function RegistrationShare({ eventId }: { eventId: string }) {
  const [share, setShare] = useState<Share | null>(null),
    [message, setMessage] = useState(""),
    [loadError, setLoadError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // Reopen the tournament's permanent link through the permission-checked endpoint.
    const controller = new AbortController();
    async function load() {
      const fallback = "Unable to load the registration link and QR code.";
      try {
        const response = await fetch(
          `/api/v1/tournaments/${eventId}/registration-share`,
          { cache: "no-store", signal: controller.signal },
        );
        const data = await response.json();
        if (!controller.signal.aborted) {
          if (response.ok) setShare(data);
          else setLoadError(data.error || fallback);
        }
      } catch {
        if (!controller.signal.aborted) setLoadError(fallback);
      }
    }
    void load();
    return () => controller.abort();
  }, [eventId, attempt]);
  function download(blob: Blob, extension: string) {
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = `tournament-registration.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function png() {
    if (!share) return;
    const scale = 8,
      size = (share.matrix.length + 8) * scale,
      canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#000";
    share.matrix.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark)
          context.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
      }),
    );
    canvas.toBlob((blob) => {
      if (blob) download(blob, "png");
    }, "image/png");
  }
  return (
    <section className="card share-card">
      <h2>Share registration</h2>
      <p className="muted">
        Let competitors scan from your phone, or print a flyer.
      </p>
      {!share ? (
        <>
          <p role="status">
            {loadError || "Loading registration link and QR code…"}
          </p>
          {loadError && (
            <button
              className="button"
              onClick={() => {
                setLoadError("");
                setAttempt((previous) => previous + 1);
              }}
            >
              Try again
            </button>
          )}
        </>
      ) : (
        <>
          <div className="share-preview">
            <Image
              unoptimized
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(share.svg)}`}
              alt="Tournament registration QR code"
              width={256}
              height={256}
            />
            <div>
              <label htmlFor="registration-url">Registration link</label>
              <input
                id="registration-url"
                aria-label="Registration link"
                readOnly
                value={share.url}
                onFocus={(event) => event.target.select()}
              />
              <p className="muted">
                The link stays the same if the tournament is renamed.
                Registration follows the event’s current status and limits.
              </p>
              <div className="toolbar">
                <button
                  className="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(share.url);
                      setMessage("Registration link copied.");
                    } catch {
                      setMessage("Select the registration link and copy it.");
                    }
                  }}
                >
                  Copy link
                </button>
                <button
                  className="button"
                  onClick={async () => {
                    try {
                      if (navigator.share)
                        await navigator.share({
                          title: share.tournament.name,
                          text: "Register for this arm wrestling tournament",
                          url: share.url,
                        });
                      else {
                        await navigator.clipboard.writeText(share.url);
                        setMessage("Registration link copied.");
                      }
                    } catch (error) {
                      if ((error as Error).name !== "AbortError")
                        setMessage("Use Copy link to share this tournament.");
                    }
                  }}
                >
                  Share from phone
                </button>
                <button className="button" onClick={png}>
                  Download PNG
                </button>
                <button
                  className="button"
                  onClick={() =>
                    download(
                      new Blob([share.svg], { type: "image/svg+xml" }),
                      "svg",
                    )
                  }
                >
                  Download SVG
                </button>
                <button className="button" onClick={() => window.print()}>
                  Print flyer
                </button>
              </div>
            </div>
          </div>
          <div className="print-flyer">
            <p>ARM WRESTLING · TOURNAMENT REGISTRATION</p>
            <h1>{share.tournament.name}</h1>
            <h2>{share.tournament.promoter}</h2>
            <p>
              {new Intl.DateTimeFormat("en-US", {
                timeZone: share.tournament.time_zone,
                dateStyle: "full",
                timeStyle: "short",
              }).format(new Date(share.tournament.starts_at))}{" "}
              · {share.tournament.time_zone}
            </p>
            <p>{share.tournament.venue}</p>
            <Image
              unoptimized
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(share.svg)}`}
              alt="Scan to open tournament registration"
              width={360}
              height={360}
            />
            <h2>Scan to register</h2>
            <p className="flyer-url">{share.url}</p>
            <p>
              View current registration availability, classes and tournament
              details online.
            </p>
          </div>
        </>
      )}
      <p role="status" className="form-message">
        {message}
      </p>
    </section>
  );
}

"use client";
import Link from "next/link";

// Unexpected failures reveal neither database messages nor account/session information.
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <section className="card narrow">
        <h1>We couldn’t load this page.</h1>
        <p className="muted">
          Please try again. If the problem continues, contact your
          administrator.
        </p>
        <button className="button primary" onClick={reset}>
          Try again
        </button>{" "}
        <Link className="button" href="/">
          Go home
        </Link>
      </section>
    </main>
  );
}

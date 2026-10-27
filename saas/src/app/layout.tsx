import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { cookies } from "next/headers";
import { currentIdentity } from "@/server/identity";
import { SessionProvider, SupportBanner } from "@/components/session-context";

// Metadata and a tiny preference script provide dark-first rendering without external fonts or scripts.
export const metadata: Metadata = {
  title: { default: "Arm Wrestling Hub", template: "%s · Arm Wrestling Hub" },
  description:
    "Accounts and promoter workspaces for the arm wrestling community.",
};
export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const actor = await currentIdentity(),
    supportCookie = (await cookies()).has("hub-support");
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('hub-appearance')==='light')document.documentElement.dataset.theme='light'}catch{}",
          }}
        />
      </head>
      <body>
        <SessionProvider
          identity={
            actor ? { id: actor.id, supportId: actor.support?.id } : null
          }
        >
          {supportCookie && (
            <SupportBanner
              subject={actor?.support ? actor.display_name : undefined}
              administrator={actor?.support?.realActorName}
              expiresAt={actor?.support?.expiresAt}
              reason={actor?.support?.reason}
            />
          )}{" "}
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}

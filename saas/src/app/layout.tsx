import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

// Metadata and a tiny preference script provide dark-first rendering without external fonts or scripts.
export const metadata: Metadata = {
  title: { default: "Arm Wrestling Hub", template: "%s · Arm Wrestling Hub" },
  description:
    "Accounts and organizer workspaces for the arm wrestling community.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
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
      <body>{children}</body>
    </html>
  );
}

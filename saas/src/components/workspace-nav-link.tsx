"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

// Highlight the visible destination only; URL state never grants access or changes server-side navigation permissions.
export function WorkspaceNavLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const link = useRef<HTMLAnchorElement>(null);
  const current =
    pathname === href ||
    (href !== "/" && pathname.startsWith(`${href}/`)) ||
    (href === "/tournaments" && pathname.startsWith("/t/")) ||
    (href === "/organizations" && pathname.startsWith("/promoters/"));

  // Keep the selected phone destination visible after direct links as well as clicks, without moving page focus.
  useEffect(() => {
    const anchor = link.current,
      navigation = anchor?.parentElement;
    if (
      current &&
      anchor &&
      navigation &&
      navigation.scrollWidth > navigation.clientWidth
    )
      anchor.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
  }, [current, pathname]);

  return (
    <Link ref={link} href={href} aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  );
}

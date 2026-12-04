"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { findNav } from "@/lib/nav";

export default function Breadcrumbs() {
  const pathname = usePathname();
  const current = findNav(pathname);

  if (!current || current.href === "/") {
    return (
      <nav className="crumbs" aria-label="Breadcrumb">
        <span>Dashboard</span>
      </nav>
    );
  }
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link href="/">Dashboard</Link>
      <span className="sep">/</span>
      <span>{current.label}</span>
    </nav>
  );
}
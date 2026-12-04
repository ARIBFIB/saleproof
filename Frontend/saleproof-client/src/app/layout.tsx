import type { Metadata } from "next";
import "./globals.css";
import { loadSite } from "@/lib/data";
import { getLang } from "@/lib/i18n";
import { feature, themeAttrs } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Optional: the public address of this site, for example https://getsaleproof.com (used for link previews).
function baseUrl(): URL | undefined {
  try {
    const u = process.env.NEXT_PUBLIC_SITE_URL;
    return u ? new URL(u) : undefined;
  } catch {
    return undefined;
  }
}

export const metadata: Metadata = {
  metadataBase: baseUrl(),
  title: { default: "SaleProof", template: "%s | SaleProof" },
  description: "Shops on getsaleproof",
  applicationName: "SaleProof",
  openGraph: { type: "website", siteName: "SaleProof" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await loadSite();
  const lang = await getLang(site);
  const { vars, dataTheme } = themeAttrs(site);
  const rtl = lang === "ur" && feature(site, "rtl", true);
  return (
    <html lang={lang} dir={rtl ? "rtl" : "ltr"} data-theme={dataTheme} style={vars as React.CSSProperties}>
      <body>{children}</body>
    </html>
  );
}
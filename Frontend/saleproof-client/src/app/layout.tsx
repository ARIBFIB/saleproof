import type { Metadata } from "next";
import "./globals.css";
import { loadSite } from "@/lib/data";
import { getLang } from "@/lib/i18n";
import { feature, themeAttrs } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SaleProof",
  description: "Shops on getsaleproof",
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
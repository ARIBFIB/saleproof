import type { Metadata, Viewport } from "next";
import "./globals.css";
import AntdProvider from "../components/AntdProvider";
import QueryProvider from "../components/QueryProvider";

export const metadata: Metadata = {
  title: "SaleProof Admin",
  description: "Admin module for getsaleproof",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  viewportFit: "cover",
};

// Applies the saved theme before first paint (prevents a light/dark flash).
const NO_FLASH =
  'try{var t=localStorage.getItem("sp-admin-theme");if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH }} />
      </head>
      <body>
        <QueryProvider>
          <AntdProvider>{children}</AntdProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
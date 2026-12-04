import type { IconName } from "@/components/Icon";

export type NavItem = { href: string; label: string; desc: string; icon: IconName };
export type NavGroup = { caption: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    caption: "Dashboard",
    items: [
      { href: "/", label: "Overview", desc: "Summary of everything you control from here.", icon: "home" },
    ],
  },
  {
    caption: "Site Control",
    items: [
      { href: "/content-manager", label: "Content Manager", desc: "Edit text and English/Urdu translations shown on the client site.", icon: "type" },
      { href: "/theme-manager", label: "Theme Manager", desc: "Colors, fonts, logo and light/dark mode.", icon: "palette" },
      { href: "/component-designer", label: "Component Designer", desc: "Pick ready-made designs for buttons and other client site parts.", icon: "layout" },
      { href: "/add-component", label: "Add Component", desc: "Paste a component prompt, preview it and save it to your component library.", icon: "layout" },
      { href: "/media-library", label: "Media Library", desc: "Upload and manage images and files.", icon: "image" },
      { href: "/downloads-manager", label: "App Downloads", desc: "Upload .exe, .apk, .ipa or any file and show it as a download on the client site.", icon: "download" },
      { href: "/ads-manager", label: "Ads Manager", desc: "Create banners and choose where they show on client sites.", icon: "trending" },
    ],
  },
  {
    caption: "Structure",
    items: [
      { href: "/subdomain-manager", label: "Subdomain Manager", desc: "Create shops and map their subdomains on getsaleproof.", icon: "globe" },
      { href: "/data-manager", label: "Data Manager", desc: "Add or edit any JSON data used by the client.", icon: "database" },
      { href: "/feature-toggles", label: "Feature Toggles", desc: "Turn client features on or off.", icon: "toggle" },
    ],
  },
  {
    caption: "Release",
    items: [
      { href: "/publish-center", label: "Publish Center", desc: "Review drafts, publish, and roll back.", icon: "upload" },
    ],
  },
  {
    caption: "System",
    items: [
      { href: "/terminal", label: "Terminal", desc: "Type commands instead of clicking buttons.", icon: "terminal" },
      { href: "/backup", label: "Backup & Restore", desc: "Save everything from this admin to a file, or bring it back from one.", icon: "database" },
      { href: "/integrations", label: "Integrations", desc: "Payment, login, ads, messaging and backend credentials.", icon: "key" },
      { href: "/admin-users", label: "Admin Users", desc: "Manage admin accounts and roles.", icon: "users" },
      { href: "/settings", label: "Settings", desc: "Turn optional tools on or off.", icon: "settings" },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function isActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function findNav(pathname: string): NavItem | undefined {
  return NAV.find((n) => isActive(n.href, pathname));
}
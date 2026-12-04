import type { IconName } from "@/components/Icon";

// sidebar: false = the page still exists (search, breadcrumbs, permissions, old links)
// but it has no sidebar entry. It is reached through Settings instead.
export type NavItem = { href: string; label: string; desc: string; icon: IconName; sidebar?: boolean };
export type NavGroup = { caption: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    caption: "Dashboard",
    items: [
      { href: "/", label: "Overview", desc: "Summary of everything you control from here.", icon: "home" },
    ],
  },
  {
    caption: "Site",
    items: [
      { href: "/content-manager", label: "Content Manager", desc: "Edit text and English/Urdu translations shown on the client site.", icon: "type" },
      { href: "/theme-manager", label: "Theme Manager", desc: "Colors, fonts, logo and light/dark mode.", icon: "palette" },
      { href: "/media-library", label: "Media Library", desc: "Upload and manage images and files.", icon: "image" },
      { href: "/subdomain-manager", label: "Subdomain Manager", desc: "Create shops and map their subdomains on getsaleproof.", icon: "globe" },
    ],
  },
  {
    caption: "Release",
    items: [
      { href: "/publish-center", label: "Publish Center", desc: "Review drafts, publish, and roll back.", icon: "upload" },
    ],
  },
  {
    // Optional tools. Each one can be turned on or off in Settings (see lib/modules.ts).
    // A tool that is off is not shown here.
    caption: "Tools",
    items: [
      { href: "/component-designer", label: "Component Designer", desc: "Pick ready-made designs for buttons, animated backgrounds and other parts of the client site.", icon: "layout" },
      { href: "/add-component", label: "Add Component", desc: "Paste a prompt copied from 21st.dev: a preview is built and the component is added automatically.", icon: "layout" },
      { href: "/ads-manager", label: "Ads Manager", desc: "Create banners and choose where they show on client sites.", icon: "trending" },
      { href: "/downloads-manager", label: "App Downloads", desc: "Upload .exe, .apk, .ipa or any file and show it as a download on the client site.", icon: "download" },
      { href: "/data-manager", label: "Data Manager", desc: "Upload JSON, pick how it looks on the client site, and save it.", icon: "database" },
      { href: "/terminal", label: "Terminal", desc: "Type commands instead of clicking buttons.", icon: "terminal" },
    ],
  },
  {
    caption: "System",
    items: [
      { href: "/settings", label: "Settings", desc: "Optional tools, client features, team access and system tools in one place.", icon: "settings" },
      // The four pages below live inside Settings. They stay here for search, breadcrumbs and permissions.
      { href: "/feature-toggles", label: "Feature Toggles", desc: "Turn client features on or off.", icon: "toggle", sidebar: false },
      { href: "/integrations", label: "Integrations", desc: "Payment, login, ads, messaging and backend credentials.", icon: "key", sidebar: false },
      { href: "/admin-users", label: "Admin Users", desc: "Manage admin accounts and roles.", icon: "users", sidebar: false },
      { href: "/backup", label: "Backup & Restore", desc: "Save everything from this admin to a file, or bring it back from one.", icon: "database", sidebar: false },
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
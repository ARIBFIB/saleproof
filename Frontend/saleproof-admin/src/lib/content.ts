// Placeholder content. Replace with api() calls (src/lib/api.ts) when the backend is ready.
// Urdu strings use \u escapes on purpose (keeps the source ASCII-safe).

export type Entry = { key: string; section: string; en: string; ur: string };

export const SECTIONS = ["All", "Navigation", "Home", "Billing", "Footer", "Downloads"];

export const CONTENT: Entry[] = [
  { key: "nav.home", section: "Navigation", en: "Home", ur: "\u06c1\u0648\u0645" },
  { key: "nav.products", section: "Navigation", en: "Products", ur: "\u0645\u0635\u0646\u0648\u0639\u0627\u062a" },
  { key: "nav.contact", section: "Navigation", en: "Contact", ur: "\u0631\u0627\u0628\u0637\u06c1 \u06a9\u0631\u06cc\u06ba" },
  { key: "home.title", section: "Home", en: "Welcome to your shop", ur: "\u0622\u067e \u06a9\u06cc \u062f\u06a9\u0627\u0646 \u0645\u06cc\u06ba \u062e\u0648\u0634 \u0622\u0645\u062f\u06cc\u062f" },
  { key: "home.subtitle", section: "Home", en: "Fresh stock, fair prices and fast billing.", ur: "\u062a\u0627\u0632\u06c1 \u0645\u0627\u0644\u060c \u0645\u0646\u0627\u0633\u0628 \u0642\u06cc\u0645\u062a \u0627\u0648\u0631 \u062a\u06cc\u0632 \u0628\u0644\u0646\u06af\u06d4" },
  { key: "home.cta", section: "Home", en: "Shop now", ur: "\u0627\u0628\u06be\u06cc \u062e\u0631\u06cc\u062f\u0627\u0631\u06cc \u06a9\u0631\u06cc\u06ba" },
  { key: "billing.total", section: "Billing", en: "Total", ur: "\u06a9\u0644 \u0631\u0642\u0645" },
  { key: "billing.udhaar", section: "Billing", en: "Udhaar", ur: "\u0627\u062f\u06be\u0627\u0631" },
  { key: "billing.paid", section: "Billing", en: "Paid", ur: "\u0627\u062f\u0627 \u0634\u062f\u06c1" },
  { key: "billing.print", section: "Billing", en: "Print invoice", ur: "\u0631\u0633\u06cc\u062f \u067e\u0631\u0646\u0679 \u06a9\u0631\u06cc\u06ba" },
  { key: "footer.rights", section: "Footer", en: "All rights reserved", ur: "\u062c\u0645\u0644\u06c1 \u062d\u0642\u0648\u0642 \u0645\u062d\u0641\u0648\u0638 \u06c1\u06cc\u06ba" },
  { key: "footer.help", section: "Footer", en: "Need help?", ur: "" },
  { key: "downloads.title", section: "Downloads", en: "Downloads", ur: "\u0688\u0627\u0624\u0646 \u0644\u0648\u0688\u0632" },
  { key: "downloads.subtitle", section: "Downloads", en: "Get the app for your device.", ur: "\u0627\u067e\u0646\u06d2 \u0688\u06cc\u0648\u0627\u0626\u0633 \u06a9\u06d2 \u0644\u06cc\u06d2 \u0627\u06cc\u067e \u062d\u0627\u0635\u0644 \u06a9\u0631\u06cc\u06ba\u06d4" },
  { key: "downloads.button", section: "Downloads", en: "Download", ur: "\u0688\u0627\u0624\u0646 \u0644\u0648\u0688 \u06a9\u0631\u06cc\u06ba" },
];
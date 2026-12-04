// Placeholder logic (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.
// Credentials entered here stay in THIS browser. They are never added to site-data.json and never sent to the client site.

import type { IconName } from "@/components/Icon";

export type FieldKind = "text" | "select" | "area";
export type Field = {
  key: string;
  label: string;
  kind: FieldKind;
  secret?: boolean;
  options?: string[];
  place?: string;
  optional?: boolean;
};
export type Service = {
  id: string;
  name: string;
  cat: string;
  desc: string;
  note?: string;
  link?: string;
  fields: Field[];
};
export type Category = { key: string; icon: IconName; desc: string };
export type Entry = { enabled: boolean; values: Record<string, string>; updated: string };
export type Store = Record<string, Entry>;

export const INTEGRATIONS_KEY = "sp-admin-integrations";

const t = (key: string, label: string, place?: string, optional?: boolean): Field => ({ key, label, kind: "text", place, optional });
const s = (key: string, label: string, place?: string, optional?: boolean): Field => ({ key, label, kind: "text", secret: true, place, optional });
const pick = (key: string, label: string, options: string[]): Field => ({ key, label, kind: "select", options });
const area = (key: string, label: string, place?: string, optional?: boolean, secret?: boolean): Field => ({ key, label, kind: "area", place, optional, secret });
const extra = (): Field => area("extra", "Other details", "Anything else your provider gave you", true);

export const CATEGORIES: Category[] = [
  { key: "Payments", icon: "store", desc: "Take payments from shop visitors." },
  { key: "Login and signup", icon: "users", desc: "Let visitors sign in with Google, Facebook, Apple or phone." },
  { key: "Ads and marketing", icon: "trending", desc: "Ad accounts, pixels and analytics." },
  { key: "Messaging", icon: "bell", desc: "Email, SMS and WhatsApp for orders and notifications." },
  { key: "Storage and media", icon: "image", desc: "Where uploaded images and files are kept." },
  { key: "Maps and shipping", icon: "globe", desc: "Maps for listings and couriers for deliveries." },
  { key: "Security and tools", icon: "eye", desc: "Spam protection, error tracking and translation." },
  { key: "Backend tokens", icon: "key", desc: "Secrets used by your own backend server." },
];

export const SERVICES: Service[] = [
  // ---------- Payments ----------
  {
    id: "stripe", name: "Stripe", cat: "Payments", desc: "Card payments.",
    note: "Check that Stripe supports your business country before relying on it.",
    link: "https://dashboard.stripe.com/apikeys",
    fields: [pick("mode", "Mode", ["test", "live"]), t("publishable", "Publishable key", "pk_live_..."), s("secret", "Secret key", "sk_live_..."), s("webhook", "Webhook signing secret", "whsec_...", true)],
  },
  {
    id: "jazzcash", name: "JazzCash", cat: "Payments", desc: "Mobile wallet and card payments in Pakistan.",
    fields: [pick("env", "Environment", ["sandbox", "live"]), t("merchant", "Merchant ID"), s("password", "Password"), s("salt", "Integrity salt"), t("return", "Return URL", "https://...", true), extra()],
  },
  {
    id: "easypaisa", name: "Easypaisa", cat: "Payments", desc: "Mobile wallet and card payments in Pakistan.",
    fields: [pick("env", "Environment", ["sandbox", "live"]), t("store", "Store ID"), s("hash", "Hash key"), t("account", "Account number", undefined, true), extra()],
  },
  {
    id: "payfast", name: "PayFast", cat: "Payments", desc: "Pakistani bank and card gateway.",
    fields: [pick("env", "Environment", ["sandbox", "live"]), t("merchant", "Merchant ID"), s("secured", "Secured key"), extra()],
  },
  {
    id: "safepay", name: "Safepay", cat: "Payments", desc: "Pakistani card and wallet gateway.",
    fields: [pick("env", "Environment", ["sandbox", "production"]), t("public", "Public key"), s("secret", "Secret key"), s("webhook", "Webhook secret", undefined, true), extra()],
  },
  {
    id: "paypal", name: "PayPal", cat: "Payments", desc: "PayPal checkout.",
    link: "https://developer.paypal.com/dashboard/applications",
    fields: [pick("mode", "Mode", ["sandbox", "live"]), t("client", "Client ID"), s("secret", "Client secret"), t("webhook", "Webhook ID", undefined, true)],
  },
  {
    id: "cod", name: "Cash on delivery", cat: "Payments", desc: "Pay when the order arrives.",
    note: "Cash on delivery has no API key. These fields are only for the checkout page text and limit.",
    fields: [t("text", "Checkout instruction", "Pay in cash when the order is delivered", true), t("max", "Maximum order amount", "50000", true)],
  },

  // ---------- Login and signup ----------
  {
    id: "google-login", name: "Google Sign-In", cat: "Login and signup", desc: "Sign in with a Google account.",
    link: "https://console.cloud.google.com/apis/credentials",
    fields: [t("client", "Client ID", "xxxx.apps.googleusercontent.com"), s("secret", "Client secret"), t("redirect", "Redirect URI", "https://getsaleproof.com/auth/google/callback", true)],
  },
  {
    id: "facebook-login", name: "Facebook Login", cat: "Login and signup", desc: "Sign in with Facebook.",
    link: "https://developers.facebook.com/apps",
    fields: [t("app", "App ID"), s("secret", "App secret")],
  },
  {
    id: "apple-login", name: "Sign in with Apple", cat: "Login and signup", desc: "Sign in with an Apple ID.",
    link: "https://developer.apple.com/account",
    fields: [t("service", "Service ID"), t("team", "Team ID"), t("keyid", "Key ID"), area("private", "Private key (.p8 text)", "-----BEGIN PRIVATE KEY-----", false, true)],
  },
  {
    id: "firebase", name: "Firebase Auth (phone OTP)", cat: "Login and signup", desc: "Phone number sign-in with a one-time code.",
    link: "https://console.firebase.google.com",
    fields: [t("apikey", "Web API key"), t("domain", "Auth domain", "your-app.firebaseapp.com"), t("project", "Project ID"), t("appid", "App ID"), area("service", "Service account key (JSON)", "{ ... }", true, true)],
  },

  // ---------- Ads and marketing ----------
  {
    id: "google-ads", name: "Google Ads API", cat: "Ads and marketing", desc: "Manage Google Ads campaigns.",
    link: "https://ads.google.com/aw/apicenter",
    fields: [s("developer", "Developer token"), t("client", "OAuth client ID"), s("secret", "OAuth client secret"), s("refresh", "Refresh token"), t("customer", "Customer ID", "123-456-7890"), t("login", "Manager (MCC) customer ID", "123-456-7890", true)],
  },
  {
    id: "meta-ads", name: "Meta (Facebook) Ads and Pixel", cat: "Ads and marketing", desc: "Facebook and Instagram ads, pixel and conversions.",
    link: "https://business.facebook.com",
    fields: [t("pixel", "Pixel ID"), s("token", "Conversions API access token", undefined, true), t("account", "Ad account ID", "act_123456789", true)],
  },
  {
    id: "ga4", name: "Google Analytics 4", cat: "Ads and marketing", desc: "Visitor statistics.",
    link: "https://analytics.google.com",
    fields: [t("measurement", "Measurement ID", "G-XXXXXXXXXX"), s("secret", "Measurement Protocol API secret", undefined, true), t("property", "Property ID", undefined, true)],
  },
  {
    id: "gtm", name: "Google Tag Manager", cat: "Ads and marketing", desc: "Add tags without changing code.",
    link: "https://tagmanager.google.com",
    fields: [t("container", "Container ID", "GTM-XXXXXXX")],
  },
  {
    id: "tiktok", name: "TikTok Pixel", cat: "Ads and marketing", desc: "TikTok ad tracking.",
    fields: [t("pixel", "Pixel ID"), s("token", "Events API access token", undefined, true)],
  },

  // ---------- Messaging ----------
  {
    id: "sendgrid", name: "SendGrid", cat: "Messaging", desc: "Send email.",
    link: "https://app.sendgrid.com/settings/api_keys",
    fields: [s("key", "API key", "SG...."), t("from", "From email", "orders@getsaleproof.com"), t("name", "From name", "SaleProof", true)],
  },
  {
    id: "resend", name: "Resend", cat: "Messaging", desc: "Send email.",
    link: "https://resend.com/api-keys",
    fields: [s("key", "API key", "re_..."), t("from", "From email", "orders@getsaleproof.com")],
  },
  {
    id: "smtp", name: "SMTP email", cat: "Messaging", desc: "Send email through any mail server.",
    fields: [t("host", "Host", "smtp.example.com"), t("port", "Port", "587"), pick("security", "Security", ["STARTTLS", "SSL/TLS", "None"]), t("user", "Username"), s("password", "Password"), t("from", "From email")],
  },
  {
    id: "twilio", name: "Twilio", cat: "Messaging", desc: "SMS and phone OTP codes.",
    link: "https://console.twilio.com",
    fields: [t("sid", "Account SID", "AC..."), s("token", "Auth token"), t("verify", "Verify service SID", "VA...", true), t("from", "Sender number", "+1...", true)],
  },
  {
    id: "local-sms", name: "Local SMS gateway", cat: "Messaging", desc: "A Pakistani SMS provider.",
    fields: [t("provider", "Provider name"), t("url", "API URL", "https://..."), t("user", "Username"), s("key", "API key or password"), t("sender", "Sender ID or mask"), extra()],
  },
  {
    id: "whatsapp", name: "WhatsApp Business API", cat: "Messaging", desc: "Order notifications on WhatsApp.",
    link: "https://developers.facebook.com/docs/whatsapp",
    fields: [t("phone", "Phone number ID"), t("business", "Business account ID"), s("token", "Access token"), s("verify", "Webhook verify token"), s("secret", "App secret", undefined, true)],
  },

  // ---------- Storage and media ----------
  {
    id: "s3", name: "Amazon S3", cat: "Storage and media", desc: "File and image storage.",
    link: "https://console.aws.amazon.com/iam",
    fields: [t("keyid", "Access key ID", "AKIA..."), s("secret", "Secret access key"), t("region", "Region", "ap-south-1"), t("bucket", "Bucket name")],
  },
  {
    id: "cloudinary", name: "Cloudinary", cat: "Storage and media", desc: "Image upload and resizing.",
    link: "https://cloudinary.com/console",
    fields: [t("cloud", "Cloud name"), t("key", "API key"), s("secret", "API secret"), t("preset", "Upload preset", undefined, true)],
  },
  {
    id: "r2", name: "Cloudflare R2", cat: "Storage and media", desc: "File storage without download fees.",
    link: "https://dash.cloudflare.com",
    fields: [t("account", "Account ID"), t("keyid", "Access key ID"), s("secret", "Secret access key"), t("bucket", "Bucket name"), t("public", "Public URL", "https://files.example.com", true)],
  },

  // ---------- Maps and shipping ----------
  {
    id: "gmaps", name: "Google Maps", cat: "Maps and shipping", desc: "Maps for property listings and contacts.",
    link: "https://console.cloud.google.com/google/maps-apis",
    fields: [t("browser", "Browser key (limit it to your domains)"), s("server", "Server key", undefined, true)],
  },
  {
    id: "tcs", name: "TCS", cat: "Maps and shipping", desc: "Courier bookings and tracking.",
    fields: [t("user", "Username"), s("password", "Password"), t("cost", "Cost center code", undefined, true), extra()],
  },
  {
    id: "leopards", name: "Leopards Courier", cat: "Maps and shipping", desc: "Courier bookings and tracking.",
    fields: [t("key", "API key"), s("password", "API password"), extra()],
  },
  {
    id: "trax", name: "Trax", cat: "Maps and shipping", desc: "Courier bookings and tracking.",
    fields: [s("key", "API key"), t("merchant", "Merchant ID", undefined, true), extra()],
  },

  // ---------- Security and tools ----------
  {
    id: "recaptcha", name: "reCAPTCHA", cat: "Security and tools", desc: "Stops spam on forms.",
    link: "https://www.google.com/recaptcha/admin",
    fields: [pick("version", "Version", ["v3", "v2 checkbox"]), t("site", "Site key"), s("secret", "Secret key")],
  },
  {
    id: "sentry", name: "Sentry", cat: "Security and tools", desc: "Error tracking.",
    link: "https://sentry.io/settings/account/api/auth-tokens",
    fields: [t("dsn", "DSN", "https://...@sentry.io/..."), s("token", "Auth token", undefined, true)],
  },
  {
    id: "translate", name: "Translation API", cat: "Security and tools", desc: "Automatic English to Urdu text.",
    fields: [pick("provider", "Provider", ["Google Translate", "DeepL", "Microsoft Translator"]), s("key", "API key")],
  },

  // ---------- Backend tokens ----------
  {
    id: "jwt", name: "JWT secret", cat: "Backend tokens", desc: "Signs login tokens.",
    fields: [s("secret", "JWT secret"), t("expiry", "Token lifetime", "7d"), t("issuer", "Issuer", "getsaleproof", true), s("previous", "Previous secret (keep while rotating)", undefined, true)],
  },
  {
    id: "backend-api", name: "Backend API", cat: "Backend tokens", desc: "Address and token of your own server.",
    fields: [t("url", "Base URL", "https://api.getsaleproof.com"), s("token", "Service token"), s("previous", "Previous token (keep while rotating)", undefined, true)],
  },
  {
    id: "webhooks", name: "Webhook secrets", cat: "Backend tokens", desc: "Checks that incoming calls are real.",
    fields: [s("incoming", "Incoming signing secret"), s("outgoing", "Outgoing signing secret", undefined, true), t("endpoint", "Webhook endpoint URL", "https://api.getsaleproof.com/webhooks", true), s("previous", "Previous secret (keep while rotating)", undefined, true)],
  },
];

export function emptyEntry(): Entry {
  return { enabled: false, values: {}, updated: "" };
}

// Trimmed values without empty ones, keys sorted (so two entries can be compared).
export function clean(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of Object.keys(values).sort()) {
    const v = (values[k] ?? "").trim();
    if (v !== "") out[k] = v;
  }
  return out;
}

export function missingRequired(svc: Service, e: Entry): string[] {
  return svc.fields.filter((f) => !f.optional && (e.values[f.key] ?? "").trim() === "").map((f) => f.label);
}

export function filledCount(svc: Service, e: Entry): number {
  return svc.fields.filter((f) => (e.values[f.key] ?? "").trim() !== "").length;
}

export function isConfigured(svc: Service, e: Entry): boolean {
  return missingRequired(svc, e).length === 0;
}

export function mask(v: string): string {
  return v.length <= 4 ? "****" : "****" + v.slice(-4);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// Secret fields (API keys, tokens, webhook secrets) are NOT written to localStorage.
// They are kept only for this browser tab (sessionStorage) and are gone when the tab closes.
// The backend will store them safely when it is ready.
const SECRETS_KEY = "sp-admin-integrations-secrets";

function secretKeysOf(id: string): Set<string> {
  const svc = SERVICES.find((x) => x.id === id);
  return new Set(svc ? svc.fields.filter((f) => f.secret).map((f) => f.key) : []);
}

function readSecrets(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  try {
    const raw = sessionStorage.getItem(SECRETS_KEY);
    if (!raw) return out;
    const data = JSON.parse(raw) as unknown;
    if (!isObj(data)) return out;
    for (const [id, v] of Object.entries(data)) {
      if (!isObj(v)) continue;
      const vals: Record<string, string> = {};
      for (const [k, x] of Object.entries(v)) if (typeof x === "string") vals[k] = x;
      out[id] = vals;
    }
  } catch {
    /* no saved secrets */
  }
  return out;
}

export function loadStore(): Store {
  const out: Store = {};
  let oldSecrets = false;
  try {
    const raw = localStorage.getItem(INTEGRATIONS_KEY);
    if (raw) {
      const data = JSON.parse(raw) as unknown;
      if (isObj(data)) {
        for (const [id, v] of Object.entries(data)) {
          if (!isObj(v) || !isObj(v.values)) continue;
          const secretKeys = secretKeysOf(id);
          const values: Record<string, string> = {};
          for (const [k, x] of Object.entries(v.values)) {
            if (typeof x !== "string") continue;
            values[k] = x;
            if (secretKeys.has(k) && x !== "") oldSecrets = true;
          }
          out[id] = { enabled: v.enabled === true, values, updated: typeof v.updated === "string" ? v.updated : "" };
        }
      }
    }
  } catch {
    /* nothing saved yet */
  }
  for (const [id, vals] of Object.entries(readSecrets())) {
    const e = out[id];
    if (e) e.values = { ...e.values, ...vals };
  }
  // Older versions saved secrets in localStorage. Move them to the tab-only storage now.
  if (oldSecrets) saveStore(out);
  return out;
}

export function saveStore(s: Store): boolean {
  try {
    const pub: Store = {};
    const secrets: Record<string, Record<string, string>> = {};
    for (const [id, e] of Object.entries(s)) {
      const secretKeys = secretKeysOf(id);
      const values: Record<string, string> = {};
      const sv: Record<string, string> = {};
      for (const [k, x] of Object.entries(e.values)) {
        if (secretKeys.has(k)) sv[k] = x;
        else values[k] = x;
      }
      pub[id] = { ...e, values };
      if (Object.keys(sv).length > 0) secrets[id] = sv;
    }
    localStorage.setItem(INTEGRATIONS_KEY, JSON.stringify(pub));
    sessionStorage.setItem(SECRETS_KEY, JSON.stringify(secrets));
    return true;
  } catch {
    return false;
  }
}
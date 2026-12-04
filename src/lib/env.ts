import "server-only";
import { z } from "zod";

const serverEnvSchema = z.object({
  WOOCOMMERCE_URL: z.url(),
  WOOCOMMERCE_CONSUMER_KEY: z.string().min(1),
  WOOCOMMERCE_CONSUMER_SECRET: z.string().min(1),
  // No longer used: the host follows the admin "Test mode" tick box (see lib/cardstream/config.ts).
  CARDSTREAM_API_BASE_URL: z.url().optional(),
  CARDSTREAM_API_USERNAME: z.string().min(1),
  CARDSTREAM_API_PASSWORD: z.string().min(1),
  CARDSTREAM_INSTALLATION_ID: z.string().min(1),
  CARDSTREAM_WEBHOOK_SECRET: z.string().min(1),
  CRON_SECRET: z.string().min(1),
  CARDSTREAM_MOCK: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  RESEND_API_KEY: z.string().min(1),
  // Optional - a full-access Resend key + audience for marketing contacts (checkout opt-ins and
  // the bulk import). The RESEND_API_KEY above is send-only, so it can't manage audiences.
  RESEND_MARKETING_API_KEY: z.string().min(1).optional(),
  RESEND_AUDIENCE_ID: z.string().min(1).optional(),
  // One or more comma-separated staff addresses - every new-order alert, pre-order auth
  // failure and contact-form submission is sent to all of them (Resend's `to` accepts an array).
  ADMIN_NOTIFICATION_EMAIL: z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((email) => email.trim())
        .filter(Boolean)
    )
    .refine(
      (emails) => emails.length > 0 && emails.every((email) => z.email().safeParse(email).success),
      { message: "must be one or more comma-separated email addresses" }
    ),
  // Optional - Reply-To address set on every outgoing email, so customer replies go to a mailbox the
  // shop reads. Leave unset to reply to the From address (orders@).
  REPLY_TO_EMAIL: z.preprocess((v) => (v === "" ? undefined : v), z.email().optional()),
  STAFF_PASSWORD: z.string().min(1),
  // Optional per-user admin logins: JSON [{email,name,role,password}] (role owner|staff).
  ADMIN_USERS: z.string().optional(),
  // WordPress usernames/emails allowed to act as 'owner' (can refund) when signed in via WP SSO.
  SHOP_SSO_OWNER_USERS: z.string().optional(),
  STAFF_SESSION_SECRET: z.string().min(1),
  CUSTOMER_SESSION_SECRET: z.string().min(1),
  // Optional - the Pay360 sandbox (MITE) login, used while the admin "Payment mode" switch (Products
  // page) is on Sandbox. The CARDSTREAM_* login above is the live one. See lib/cardstream/config.ts.
  CARDSTREAM_SANDBOX_API_USERNAME: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  CARDSTREAM_SANDBOX_API_PASSWORD: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  CARDSTREAM_SANDBOX_INSTALLATION_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  // Optional - /admin/products (sheet → site sync) checks for these itself and returns a clear
  // error if absent, rather than these being required for the whole app to boot.
  GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL: z.string().min(1).optional(),
  GOOGLE_SHEETS_PRIVATE_KEY: z.string().min(1).optional(),
  GOOGLE_SHEETS_SPREADSHEET_ID: z.string().min(1).optional(),
  // Optional - when AIRTABLE_PRODUCTS_BASE_ID is set, the product sync reads the "Website Products"
  // and "Website Variations" tables from Airtable instead of the Google Sheet (see lib/product-source.ts).
  AIRTABLE_TOKEN: z.string().min(1).optional(),
  AIRTABLE_PRODUCTS_BASE_ID: z.string().min(1).optional(),
  // Optional - only needed for the write side of Christmas settings (/admin/guide's on/off +
  // premium controls). Reading those settings (isChristmasShopActive, getChristmasPremiumPercent)
  // uses the separate read-only EDGE_CONFIG connection string and works without these.
  VERCEL_API_TOKEN: z.string().min(1).optional(),
  VERCEL_TEAM_ID: z.string().min(1).optional(),
  EDGE_CONFIG_ID: z.string().min(1).optional(),
});

let cached: z.infer<typeof serverEnvSchema> | null = null;

/** Validates required server-only env vars on first access; throws with a clear message if misconfigured. */
export function getServerEnv() {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid/missing environment variables:\n${parsed.error.issues
        .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
        .join("\n")}\n\nSee .env.example for the full list.`
    );
  }
  cached = parsed.data;
  return cached;
}

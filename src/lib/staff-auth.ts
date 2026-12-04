import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getServerEnv } from "@/lib/env";

const COOKIE_NAME = "staff_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24h

export type AdminRole = "owner" | "staff" | "super_admin";

export interface AdminSession {
  email: string;
  name: string;
  role: AdminRole;
}

interface AdminUser {
  email: string;
  name: string;
  role: AdminRole;
  password: string;
}

/** Per-user admin accounts, from the ADMIN_USERS env (JSON: [{email,name,role,password}]). */
function adminUsers(): AdminUser[] {
  const raw = getServerEnv().ADMIN_USERS;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (u): u is AdminUser =>
          !!u &&
          typeof (u as AdminUser).email === "string" &&
          typeof (u as AdminUser).password === "string" &&
          ((u as AdminUser).role === "owner" || (u as AdminUser).role === "staff" || (u as AdminUser).role === "super_admin")
      )
      .map((u) => ({ email: u.email, name: u.name || u.email, role: u.role, password: u.password }));
  } catch {
    return [];
  }
}

function sign(value: string): string {
  return createHmac("sha256", getServerEnv().STAFF_SESSION_SECRET).update(value).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Verifies email + password against ADMIN_USERS; returns the session identity or null. */
export function verifyAdminCredentials(email: string, password: string): AdminSession | null {
  const user = adminUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || user.password !== password) return null;
  return { email: user.email, name: user.name, role: user.role };
}

export function createSessionCookieValue(session: AdminSession): string {
  const expiry = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const signature = sign(`${expiry}.${payload}`);
  return `${expiry}.${payload}.${signature}`;
}

function parseSession(value: string | undefined | null): AdminSession | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [expiryStr, payload, signature] = parts;
  const expiry = Number(expiryStr);
  if (!Number.isFinite(expiry) || expiry < Date.now()) return null;
  if (!safeEqual(sign(`${expiryStr}.${payload}`), signature)) return null;
  try {
    const obj = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<AdminSession>;
    if (obj && typeof obj.email === "string" && (obj.role === "owner" || obj.role === "staff" || obj.role === "super_admin")) {
      return { email: obj.email, name: obj.name || obj.email, role: obj.role };
    }
  } catch {
    // ignore
  }
  return null;
}

export function isValidSessionCookieValue(value: string | undefined | null): boolean {
  if (parseSession(value)) return true;
  // Legacy 2-part cookie (single shared password era): valid for access but has no identity, so it
  // can never refund (see getAdminSession returning null).
  if (value) {
    const parts = value.split(".");
    if (parts.length === 2) {
      const expiry = Number(parts[0]);
      if (!Number.isFinite(expiry) || expiry < Date.now()) return false;
      return safeEqual(sign(String(expiry)), parts[1]);
    }
  }
  return false;
}

/** The signed-in admin's identity (email/name/role), or null for legacy/anonymous sessions. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  return parseSession(store.get(COOKIE_NAME)?.value);
}

/** Server Component / Route Handler helper - is anyone signed in (any role / legacy)? */
export async function isStaffAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return isValidSessionCookieValue(store.get(COOKIE_NAME)?.value);
}

export const STAFF_COOKIE_NAME = COOKIE_NAME;
export const STAFF_SESSION_TTL_MS = SESSION_TTL_MS;

/** Finds a configured admin user by email (for login links / invites). */
export function findAdminUser(email: string): AdminSession | null {
  const user = adminUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  return user ? { email: user.email, name: user.name, role: user.role } : null;
}

/** A signed, expiring link that signs a known admin in directly (no password). */
export function createLoginLink(email: string, ttlMs = 24 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const sig = sign(`login-as:${email.toLowerCase()}:${exp}`);
  return `/admin/login-as?e=${encodeURIComponent(email)}&exp=${exp}&sig=${sig}`;
}

export function verifyLoginLink(email: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return safeEqual(sign(`login-as:${email.toLowerCase()}:${exp}`), sig);
}

/**
 * auth.js — Centralized Auth Session Storage
 *
 * WHY sessionStorage?
 * ------------------
 * localStorage is SHARED across ALL tabs of the same browser.
 * If Staff logs in Tab 1 and Admin logs in Tab 2, they overwrite
 * each other's session — causing role contamination.
 *
 * sessionStorage is ISOLATED per tab — each tab has its own
 * independent session. This is how enterprise apps handle
 * multi-role, multi-session scenarios.
 *
 * USAGE:
 *   import { getToken, getUser, setSession, clearSession } from "@/lib/auth";
 */

const isBrowser = typeof window !== "undefined";

// ── Read ──────────────────────────────────────────────────────────────────────

/** Get the JWT token for this tab's session. */
export const getToken = () => {
  if (!isBrowser) return null;
  return sessionStorage.getItem("token");
};

/** Get the parsed user object for this tab's session. */
export const getUser = () => {
  if (!isBrowser) return null;
  try {
    const raw = sessionStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** Get a specific field from the user object. */
export const getUserField = (field) => {
  const user = getUser();
  return user ? user[field] : null;
};

// ── Write ─────────────────────────────────────────────────────────────────────

/**
 * Save token + user to this tab's session.
 * Called after a successful login.
 */
export const setSession = (token, user) => {
  if (!isBrowser) return;
  sessionStorage.setItem("token", token);
  sessionStorage.setItem("user", JSON.stringify(user));
};

// ── Clear ─────────────────────────────────────────────────────────────────────

/**
 * Clear only auth keys from this tab's session.
 * Does NOT touch non-auth localStorage data (theme, drafts, etc.)
 */
export const clearSession = () => {
  if (!isBrowser) return;
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
};

/**
 * Check if there is an active session in this tab.
 */
export const hasSession = () => {
  if (!isBrowser) return false;
  return !!sessionStorage.getItem("token") && !!sessionStorage.getItem("user");
};

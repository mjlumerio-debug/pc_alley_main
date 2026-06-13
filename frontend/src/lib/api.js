const rawBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const API_BASE_URL = rawBaseUrl
  ? rawBaseUrl.replace(/\/$/, "")
  : "";
const SOCKET_BASE_URL = (process.env.NEXT_PUBLIC_SOCKET_BASE_URL?.trim() || rawBaseUrl || "http://localhost:5000")
  .replace(/\/$/, "");

const apiUrl = (path) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

const getApiErrorMessage = (error, fallbackMessage) => {
  if (error?.name === "TypeError") {
    return "Backend server is offline. Start the backend server, then refresh this page.";
  }
  return fallbackMessage;
};

// Lazy import to avoid circular deps — auth.js uses no imports from api.js
const getAuthToken = () => {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem("token");
};

const clearAuthSession = () => {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
};

/**
 * apiFetch — Safe centralized fetch wrapper.
 * - Automatically attaches the JWT token from localStorage.
 * - Safely parses JSON (never crashes if backend returns HTML/text).
 * - Auto-clears session and redirects to login on 401/403 token errors.
 * - Returns { ok, status, data } always — never throws on API errors.
 */
const apiFetch = async (path, options = {}) => {
  const token = getAuthToken();

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  // Don't set Content-Type for FormData (browser sets it with boundary)
  if (options.body instanceof FormData) {
    delete headers["Content-Type"];
  }

  try {
    const res = await fetch(apiUrl(path), { ...options, headers });

    // Safe JSON parse — never crash on HTML error pages
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      console.error(`[apiFetch] Non-JSON response from ${path}:`, text.substring(0, 200));
      data = { message: "Server returned an unexpected response. Check if the backend is running." };
    }

    // Auto-logout on token invalid / expired
    if ((res.status === 401 || res.status === 403) && data?.message?.toLowerCase().includes("token")) {
      console.warn("[apiFetch] Token invalid or expired — clearing session and redirecting to login.");
      if (typeof window !== "undefined") {
        clearAuthSession();
        window.location.replace("/");
      }
      return { ok: false, status: res.status, data };
    }

    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    // Network error (backend offline)
    console.error(`[apiFetch] Network error for ${path}:`, err.message);
    return {
      ok: false,
      status: 0,
      data: { message: "Backend server is offline. Make sure the backend is running on port 5000." },
    };
  }
};

export { API_BASE_URL, SOCKET_BASE_URL, apiUrl, getApiErrorMessage, apiFetch };

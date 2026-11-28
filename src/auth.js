const BACKEND = "https://neuronet-backend.onrender.com";
const TOKEN_KEY = "neuronet.auth-token.v1";

export function getAuthToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function saveAuthToken(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new Error("The sign-in service returned an invalid account token.");
  }
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    throw new Error("This browser could not save the sign-in session. Please enable local site storage and try again.");
  }
}

export function clearAuthToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // The app can still continue locally if browser storage is unavailable.
  }
}

export function authHeaders(headers = {}) {
  const token = getAuthToken();
  return token
    ? { ...headers, Authorization: `Bearer ${token}` }
    : { ...headers };
}

// Google returns to GitHub Pages with a one-use code in the URL fragment.
// Remove it from the address bar before making any network request.
export async function completeAuthRedirect() {
  const url = new URL(window.location.href);
  if (!url.hash) return false;

  const fragment = new URLSearchParams(url.hash.slice(1));
  const code = fragment.get("nn_auth");
  if (!code) return false;

  fragment.delete("nn_auth");
  const remainingFragment = fragment.toString();
  const cleanUrl = url.pathname + url.search + (remainingFragment ? `#${remainingFragment}` : "");
  window.history.replaceState(window.history.state, "", cleanUrl);
  clearAuthToken();

  const response = await fetch(`${BACKEND}/auth/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    cache: "no-store",
    body: JSON.stringify({ code })
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.token !== "string") {
    throw new Error(result.error || `Sign-in exchange failed (HTTP ${response.status}).`);
  }

  saveAuthToken(result.token);
  return true;
}

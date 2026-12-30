const BACKEND = "https://neuronet-backend.onrender.com";
export const AUTH_TOKEN_KEY = "neuronet.auth-token.v1";
const TOKEN_KEY = AUTH_TOKEN_KEY;
const DEVICE_ID_KEY = "neuronet.device-id.v1";

export function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (typeof existing === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
      return existing;
    }
  } catch {}

  const cryptoApi = window.crypto || globalThis.crypto;
  let id = "";
  if (typeof cryptoApi?.randomUUID === "function") {
    id = cryptoApi.randomUUID();
  } else if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  } else {
    throw new Error("This browser cannot generate a secure device identifier.");
  }

  try { window.localStorage.setItem(DEVICE_ID_KEY, id); } catch {}
  return id;
}

let googleClientId = "";
let googleAuthReady = null;
let googleScriptReady = null;
let googleAuthError = null;
let nativeAuthSignalsConnected = false;
let nativeLoginErrorHandler = null;
let verifiedAuthSession = null;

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
    verifiedAuthSession = null;
  } catch {
    throw new Error("This browser could not save the sign-in session. Please enable local site storage and try again.");
  }
}

export function clearAuthToken() {
  verifiedAuthSession = null;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // The app can still continue locally if browser storage is unavailable.
  }
}

export function rememberVerifiedAuthSession(user, token = getAuthToken()) {
  const accountId = String(user?.id || "");
  if (!accountId || !token || getAuthToken() !== token) {
    verifiedAuthSession = null;
    throw new Error("The account session changed during authentication. Reload NeuroNet and try again.");
  }
  verifiedAuthSession = Object.freeze({ accountId, token });
  return verifiedAuthSession;
}

export function getVerifiedAuthSession(user) {
  const session = verifiedAuthSession;
  if (!session || !user?.id || String(user.id) !== session.accountId) {
    throw new Error("NeuroNet has no verified session for this account. Reload and sign in again.");
  }
  assertAuthSessionCurrent(session);
  return session;
}

export function assertAuthSessionCurrent(session) {
  if (!session || verifiedAuthSession !== session || getAuthToken() !== session.token) {
    throw new Error("The NeuroNet account session changed in another tab. Reload before continuing.");
  }
  return true;
}

export function authHeaders(headers = {}, token = getAuthToken()) {
  return token
    ? { ...headers, Authorization: `Bearer ${token}` }
    : { ...headers };
}

function loadGoogleIdentityServices() {
  if (window.google?.accounts?.oauth2?.initCodeClient) return Promise.resolve();
  if (googleScriptReady) return googleScriptReady;

  googleScriptReady = new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-neuronet-google-identity]");
    const script = existing || document.createElement("script");

    const onLoad = () => {
      if (window.google?.accounts?.oauth2?.initCodeClient) resolve();
      else reject(new Error("Google sign-in did not initialise correctly."));
    };
    const onError = () => reject(new Error("Google sign-in could not load. Check whether Google services are reachable on this network."));

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.neuronetGoogleIdentity = "true";
      document.head.appendChild(script);
    }
  }).catch((error) => {
    googleScriptReady = null;
    throw error;
  });

  return googleScriptReady;
}

export function prepareGoogleAuth() {
  if (window.__NEURONET_NATIVE_HOST__ === true) {
    googleAuthReady = Promise.resolve(true);
    return googleAuthReady;
  }
  if (googleAuthReady) return googleAuthReady;

  googleAuthReady = Promise.all([
    loadGoogleIdentityServices(),
    fetch(`${BACKEND}/auth/config`, {
      credentials: "omit",
      cache: "no-store"
    }).then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.clientId !== "string" || !result.clientId) {
        throw new Error(result.error || "Google sign-in is not available right now.");
      }
      return result.clientId;
    })
  ]).then(([, clientId]) => {
    googleClientId = clientId;
    googleAuthError = null;
    return true;
  }).catch((error) => {
    googleAuthReady = null;
    googleAuthError = error;
    throw error;
  });

  return googleAuthReady;
}

function randomState() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function exchangeGoogleCode(response, expectedState, onError) {
  try {
    if (response?.error) throw new Error("Google sign-in was not completed.");
    if (typeof response?.code !== "string" || !response.code) {
      throw new Error("Google did not return an authorisation code.");
    }
    if (response.state && response.state !== expectedState) {
      throw new Error("Google sign-in could not be verified. Please try again.");
    }

    const exchange = await fetch(`${BACKEND}/auth/exchange`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XmlHttpRequest"
      },
      credentials: "omit",
      cache: "no-store",
      body: JSON.stringify({ code: response.code, deviceId: getOrCreateDeviceId() })
    });
    const result = await exchange.json().catch(() => ({}));
    if (!exchange.ok || typeof result.token !== "string") {
      throw new Error(result.error || `Sign-in failed (HTTP ${exchange.status}).`);
    }

    saveAuthToken(result.token);
    window.location.reload();
  } catch (error) {
    onError?.(error.message || "Google sign-in failed.");
  }
}

// Called directly from the sign-in button, so requestCode() retains the
// browser's user-gesture context and can open Google's popup.
export function startGoogleLogin({ onError } = {}) {
  if (window.__NEURONET_NATIVE_HOST__ === true) {
    const bridge = window.neuronetNativeAuth;
    if (!bridge || typeof bridge.startGoogleLogin !== "function") {
      onError?.("The native sign-in service is still starting. Please try again.");
      return false;
    }

    nativeLoginErrorHandler = onError;
    if (!nativeAuthSignalsConnected) {
      bridge.loginSucceeded.connect((token) => {
        try {
          saveAuthToken(token);
          window.location.reload();
        } catch (error) {
          nativeLoginErrorHandler?.(error.message || "Could not save the sign-in session.");
        }
      });
      bridge.loginFailed.connect((message) => {
        nativeLoginErrorHandler?.(message || "Google sign-in failed.");
      });
      nativeAuthSignalsConnected = true;
    }

    bridge.startGoogleLogin();
    return true;
  }

  if (!googleClientId || !window.google?.accounts?.oauth2?.initCodeClient) {
    void prepareGoogleAuth().catch(() => {});
    onError?.(googleAuthError?.message || "Google sign-in is still initialising. Please try again in a moment.");
    return false;
  }

  const state = randomState();
  const client = window.google.accounts.oauth2.initCodeClient({
    client_id: googleClientId,
    scope: "openid email profile",
    ux_mode: "popup",
    state,
    callback: (response) => {
      void exchangeGoogleCode(response, state, onError);
    },
    error_callback: (error) => {
      if (error?.type === "popup_failed_to_open") {
        onError?.("The Google sign-in popup was blocked. Allow popups for NeuroNet and try again.");
      }
    }
  });

  client.requestCode();
  return true;
}

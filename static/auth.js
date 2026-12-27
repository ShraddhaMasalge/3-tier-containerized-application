(() => {
  const tokenKey = "pdf-studio-access-token";
  const stateKey = "pdf-studio-oauth-state";
  const verifierKey = "pdf-studio-pkce-verifier";
  const state = { config: null, token: sessionStorage.getItem(tokenKey) || "" };
  let resolveAuth;
  window.authReady = new Promise((resolve) => { resolveAuth = resolve; });

  const gate = () => document.getElementById("authGate");
  const message = (text) => {
    const el = document.getElementById("authMessage");
    if (el) el.textContent = text;
  };
  const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  async function challengeFor(verifier) {
    return encode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  }

  async function beginSignIn() {
    if (!state.config?.authentication_enabled) return message("Cognito is not configured on this server yet.");
    const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
    const oauthState = encode(crypto.getRandomValues(new Uint8Array(24)));
    sessionStorage.setItem(verifierKey, verifier);
    sessionStorage.setItem(stateKey, oauthState);
    const url = new URL(`${state.config.cognito_domain}/oauth2/authorize`);
    url.search = new URLSearchParams({
      client_id: state.config.cognito_client_id,
      response_type: "code",
      scope: "openid email profile aws.cognito.signin.user.admin",
      redirect_uri: `${location.origin}/auth/callback`,
      state: oauthState,
      code_challenge_method: "S256",
      code_challenge: await challengeFor(verifier),
    }).toString();
    location.assign(url.toString());
  }

  async function finishCallback() {
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    if (!code) return false;
    const verifier = sessionStorage.getItem(verifierKey);
    const expectedState = sessionStorage.getItem(stateKey);
    if (!verifier || !expectedState || params.get("state") !== expectedState) {
      message("Sign-in could not be verified. Please try again.");
      history.replaceState({}, "", "/");
      return false;
    }
    const response = await fetch(`${state.config.cognito_domain}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: state.config.cognito_client_id,
        code,
        redirect_uri: `${location.origin}/auth/callback`,
        code_verifier: verifier,
      }),
    });
    if (!response.ok) throw new Error("Cognito did not complete sign-in.");
    const tokens = await response.json();
    state.token = tokens.access_token;
    sessionStorage.setItem(tokenKey, state.token);
    sessionStorage.removeItem(verifierKey);
    sessionStorage.removeItem(stateKey);
    history.replaceState({}, "", "/");
    return true;
  }

  function signOut() {
    state.token = "";
    sessionStorage.removeItem(tokenKey);
    const url = new URL(`${state.config.cognito_domain}/logout`);
    url.search = new URLSearchParams({
      client_id: state.config.cognito_client_id,
      logout_uri: location.origin + "/",
    }).toString();
    location.assign(url.toString());
  }

  function patchFetch() {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
      if (url.origin === location.origin && url.pathname.startsWith("/api/") && state.token) {
        headers.set("Authorization", `Bearer ${state.token}`);
      }
      const response = await originalFetch(input, { ...init, headers });
      if (response.status === 401 && state.token && url.origin === location.origin) {
        state.token = "";
        sessionStorage.removeItem(tokenKey);
        location.reload();
      }
      return response;
    };
  }

  async function start() {
    document.getElementById("authSignIn")?.addEventListener("click", beginSignIn);
    document.getElementById("authLogout")?.addEventListener("click", signOut);
    patchFetch();
    try {
      const response = await fetch("/api/config");
      state.config = await response.json();
      if (!state.config.authentication_enabled) {
        message("Authentication setup is required before the workspace can be used.");
        return;
      }
      const callbackComplete = await finishCallback();
      if (!state.token && !callbackComplete) {
  const params = new URLSearchParams(location.search);

  if (location.pathname === "/auth/callback" || params.has("error")) {
    message("Sign-in could not be completed. Please try again.");
    return;
  }

  message("Redirecting to secure login...");
  await beginSignIn();
  return;
}
      gate()?.classList.add("hidden");
      document.body.dataset.authenticated = "true";
      const accountEmail = document.getElementById("accountMenuEmail");
      if (accountEmail) accountEmail.textContent = "Signed in";
      resolveAuth(true);
      const accessPayload = JSON.parse(atob(state.token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      const expiresIn = Math.max(0, accessPayload.exp * 1000 - Date.now());
      setTimeout(() => { if (state.token) location.reload(); }, expiresIn);
    } catch (error) {
      message(error.message || "Sign-in is temporarily unavailable.");
    }
  }

  document.addEventListener("DOMContentLoaded", start);
})();

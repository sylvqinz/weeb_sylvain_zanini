import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";

export const API_URL = import.meta.env.VITE_API_URL;

type SessionRequestConfig = AxiosRequestConfig & {
  skipAuthRefresh?: boolean;
};

const publicRequestConfig: SessionRequestConfig = { skipAuthRefresh: true };

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  _retry?: boolean;
  skipAuthRefresh?: boolean;
};

let refreshTokenRequest: Promise<string | null> | null = null;
let redirectingToLogin = false;
let sessionVersion = 0;
const sessionClearListeners = new Set<() => void>();

export function subscribeToSessionClear(listener: () => void) {
  sessionClearListeners.add(listener);
  return () => { sessionClearListeners.delete(listener); };
}

export function endLocalSession() {
  sessionStorage.setItem("logged_out", "true");
  clearAccessToken();
}

export async function waitForPendingRefresh() {
  await refreshTokenRequest;
}

function excludesAutomaticRefresh(config: RetriableRequestConfig) {
  const pathname = new URL(config.url ?? "", config.baseURL ?? window.location.origin).pathname;
  return config.skipAuthRefresh || /\/users\/(?:login|logout|token\/refresh)\/?$/.test(pathname);
}

function redirectToLogin() {
  const loginPath = `${import.meta.env.BASE_URL}login`;
  if (!redirectingToLogin && window.location.pathname !== loginPath) {
    redirectingToLogin = true;
    window.location.assign(loginPath);
  }
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

export function getAccessToken() {
  return sessionStorage.getItem("access");
}

export function setAccessToken(token: string) {
  sessionVersion += 1;
  sessionStorage.setItem("access", token);
  sessionStorage.removeItem("logged_out");
  redirectingToLogin = false;
}

export function clearAccessToken() {
  sessionVersion += 1;
  sessionStorage.removeItem("access");
  sessionClearListeners.forEach((listener) => listener());
}

function extractRefreshToken(data: { access?: unknown }) {
  const token = data.access;
  return typeof token === "string" && token.trim() ? token : null;
}

export function refreshStoredAccessToken() {
  // Une deconnexion volontaire doit persister au rechargement, meme si le reseau a echoue.
  if (sessionStorage.getItem("logged_out") === "true") return Promise.resolve(null);

  if (!refreshTokenRequest) {
    const version = sessionVersion;
    refreshTokenRequest = api
      .post<{ access?: unknown }>("/users/token/refresh/", {}, { ...publicRequestConfig, withCredentials: true })
      .then((response) => {
        // Une deconnexion ou une nouvelle connexion a invalide cette ancienne requete.
        if (version !== sessionVersion) return null;
        const token = extractRefreshToken(response.data);

        if (!token) {
          clearAccessToken();
          return null;
        }

        setAccessToken(token);
        return token;
      })
      .catch(() => {
        if (version === sessionVersion) clearAccessToken();
        return null;
      })
      .finally(() => {
        refreshTokenRequest = null;
      });
  }

  return refreshTokenRequest;
}

export class ApiError extends Error {
  code?: string;
  details?: string[];
  retryAfterSeconds?: number;

  constructor(message: string, code?: string, details?: string[], retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function rateLimitError(retryAfter: unknown) {
  const value = typeof retryAfter === "string" || typeof retryAfter === "number" ? String(retryAfter).trim() : "";
  const delay = /^\d+(\.\d+)?$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  const seconds = Number.isFinite(delay) ? Math.max(0, Math.ceil(delay)) : undefined;
  const message = seconds === undefined
    ? "Trop de tentatives. Veuillez patienter avant de réessayer."
    : `Trop de tentatives. Veuillez réessayer dans ${seconds} seconde${seconds > 1 ? "s" : ""}.`;
  return new ApiError(message, "RATE_LIMITED", undefined, seconds);
}

function getErrorCode(data: unknown): string | undefined {
  if (!data || typeof data !== "object") {
    return undefined;
  }

  const errors = data as Record<string, unknown>;
  const possibleErrorCode = [errors.error, errors.detail, errors.message].find(
    (value): value is string => typeof value === "string" && /^[A-Z][A-Z0-9_]+$/.test(value),
  );
  const code = errors.error_code || errors.code || possibleErrorCode;

  if (typeof code === "string" && code.trim()) {
    return code;
  }

  return getErrorCode(errors.errors) || getErrorCode(errors.error);
}

function getErrorDetails(data: unknown): string[] | undefined {
  if (!data || typeof data !== "object") {
    return undefined;
  }

  const errors = data as Record<string, unknown>;

  if (Array.isArray(errors.details)) {
    const details = errors.details.filter(
      (detail): detail is string => typeof detail === "string" && detail.trim().length > 0,
    );

    if (details.length > 0) {
      return details;
    }
  }

  return getErrorDetails(errors.errors) || getErrorDetails(errors.error);
}

export function isApiErrorCode(error: unknown, code: string) {
  return error instanceof ApiError && error.code === code;
}

// Le backend peut renvoyer plusieurs formats d'erreurs; on les reduit en message lisible.
export function formatErrorMessage(data: unknown): string {
  if (!data || typeof data !== "object") {
    return "Une erreur est survenue pendant la requête.";
  }

  const errors = data as Record<string, unknown>;
  const simpleMessage = errors.detail || errors.details || errors.message || errors.error;

  if (typeof simpleMessage === "string") {
    return simpleMessage;
  }

  if (Array.isArray(simpleMessage)) {
    return simpleMessage.join(" ");
  }

  if (errors.errors && typeof errors.errors === "object") {
    const nestedMessage: string = formatErrorMessage(errors.errors);

    if (nestedMessage) {
      return nestedMessage;
    }
  }

  return Object.entries(errors)
    .filter(([field]) => field !== "error_code" && field !== "code")
    .map(([field, value]) => {
      if (Array.isArray(value)) {
        return `${field}: ${value.join(", ")}`;
      }

      if (typeof value === "string") {
        return `${field}: ${value}`;
      }

      return `${field}: ${JSON.stringify(value)}`;
    })
    .join(" ");
}

export async function publicPost<T>(path: string, payload: object) {
  try {
    const response = await api.post<T>(path, payload, publicRequestConfig);
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (!error.response) {
        throw new Error("Impossible de contacter le serveur.");
      }

      throw new ApiError(
        formatErrorMessage(error.response.data),
        getErrorCode(error.response.data),
        getErrorDetails(error.response.data),
      );
    }

    throw error;
  }
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();

  if (token && !(config as RetriableRequestConfig).skipAuthRefresh) {
    config.headers.set("Authorization", `Bearer ${token}`);
  } else {
    config.headers.delete("Authorization");
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (!axios.isAxiosError(error) || !error.response) {
      return Promise.reject(error);
    }

    if (error.response.status === 429) {
      return Promise.reject(rateLimitError(error.response.headers["retry-after"]));
    }

    const originalRequest = (error.config ?? error.response.config) as RetriableRequestConfig | undefined;

    if (
      error.response.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      excludesAutomaticRefresh(originalRequest)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    // Un autre 401 a pu deja renouveler le token pendant cette requete.
    const currentToken = getAccessToken();
    const failedAuthorization = originalRequest.headers.get("Authorization");
    // Un autre refresh a echoue, ou l'utilisateur s'est deconnecte entre-temps.
    if (!currentToken && failedAuthorization) return Promise.reject(error);
    const token = currentToken && failedAuthorization !== `Bearer ${currentToken}`
      ? currentToken
      : await refreshStoredAccessToken();

    if (!token) {
      if (sessionStorage.getItem("logged_out") !== "true") redirectToLogin();
      return Promise.reject(error);
    }

    originalRequest.headers.set("Authorization", `Bearer ${token}`);
    return api.request(originalRequest);
  },
);

export async function request<T>(path: string, config: AxiosRequestConfig = {}) {
  try {
    const response = await api.request<T>({
      url: path,
      ...config,
    });

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new ApiError(
        formatErrorMessage(error.response?.data),
        getErrorCode(error.response?.data),
        getErrorDetails(error.response?.data),
      );
    }

    throw error;
  }
}

export default api;

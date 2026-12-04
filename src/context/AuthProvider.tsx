import { useEffect, useMemo, useState } from "react";
import {
  getCurrentUserClaims,
  confirmEmailChange as confirmEmailChangeRequest,
  confirmTwoFactor as confirmTwoFactorRequest,
  disableTwoFactor as disableTwoFactorRequest,
  fetchCurrentUser,
  isAuthenticated as hasAccessToken,
  login as loginRequest,
  logout as logoutRequest,
  refreshAccessToken,
  register as registerRequest,
  setupTwoFactor as setupTwoFactorRequest,
  updateProfile as updateProfileRequest,
  verifyTwoFactorLogin as verifyTwoFactorLoginRequest,
  type AuthUser,
} from "../lib/auth";
import { AuthContext, type AuthContextValue, type AuthProviderProps } from "./auth-context";
import { subscribeToSessionClear } from "../lib/api";

export function AuthProvider({ children }: AuthProviderProps) {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let ignore = false;
    let invalidated = false;
    const unsubscribe = subscribeToSessionClear(() => {
      invalidated = true;
      setAuthenticated(false);
      setUser(null);
      setChecking(false);
    });

    // Au chargement, on rehydrate la session depuis l'access token ou le refresh cookie.
    async function initializeSession() {
      if (hasAccessToken()) {
        try {
          const currentUser = await fetchCurrentUser();

          if (!ignore && !invalidated) {
            setAuthenticated(true);
            setUser(currentUser);
          }
        } catch {
          if (!ignore && !invalidated) {
            const sessionExists = hasAccessToken();
            setAuthenticated(sessionExists);
            setUser(sessionExists ? getCurrentUserClaims() : null);
          }
        } finally {
          if (!ignore) {
            setChecking(false);
          }
        }
        return;
      }

      const token = await refreshAccessToken();
      const currentUser = token ? await fetchCurrentUser().catch(() => getCurrentUserClaims()) : null;

      if (!ignore && !invalidated) {
        const sessionExists = Boolean(token) && hasAccessToken();
        setAuthenticated(sessionExists);
        setUser(sessionExists ? currentUser : null);
        setChecking(false);
      }
    }

    initializeSession();

    return () => {
      ignore = true;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      authenticated,
      checking,
      user,
      async login(payload) {
        const result = await loginRequest(payload);

        if (!result.requiresTwoFactor) {
          setAuthenticated(true);
          setUser(result.user);
        }

        return result;
      },
      async verifyTwoFactorLogin(payload) {
        const session = await verifyTwoFactorLoginRequest(payload);
        setAuthenticated(true);
        setUser(session.user);
        return session;
      },
      async register(payload) {
        const session = await registerRequest(payload);
        setAuthenticated(Boolean(session));
        setUser(session?.user || null);
        return session;
      },
      async updateProfile(payload) {
        const response = await updateProfileRequest(payload);
        if (response.user) {
          setUser(response.user);
        }
        return response;
      },
      async confirmEmailChange(payload) {
        const response = await confirmEmailChangeRequest(payload);

        if (authenticated && response.user) {
          setUser(response.user);
        }

        return response;
      },
      setupTwoFactor() {
        return setupTwoFactorRequest();
      },
      async confirmTwoFactor(code) {
        await confirmTwoFactorRequest(code);
        setUser((currentUser) => currentUser && { ...currentUser, is_two_factor_enabled: true });
      },
      async disableTwoFactor(code) {
        await disableTwoFactorRequest(code);
        setUser((currentUser) => currentUser && { ...currentUser, is_two_factor_enabled: false });
      },
      async logout() {
        try {
          await logoutRequest();
        } finally {
          setAuthenticated(false);
          setUser(null);
          setChecking(false);
        }
      },
      async refreshSession() {
        const token = await refreshAccessToken();
        const currentUser = token ? await fetchCurrentUser().catch(() => getCurrentUserClaims()) : null;

        const sessionExists = Boolean(token) && hasAccessToken();
        setAuthenticated(sessionExists);
        setUser(sessionExists ? currentUser : null);
        return sessionExists ? token : null;
      },
    }),
    [authenticated, checking, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

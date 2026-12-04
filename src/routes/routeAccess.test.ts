import { describe, expect, it } from "vitest";
import { isGuestOnlyRoute, isPublicRoute } from "./routeAccess";

describe("routeAccess", () => {
  it.each(["/", "/contact", "/blog", "/blog/mon-article", "/reset-password"])(
    "reconnaît %s comme route publique",
    (pathname) => {
      expect(isPublicRoute(pathname)).toBe(true);
    },
  );

  it.each(["/account", "/account/settings", "/admin", "/articles/new"])(
    "reconnaît %s comme route protégée",
    (pathname) => {
      expect(isPublicRoute(pathname)).toBe(false);
    },
  );

  it("limite les routes invité à la connexion et à l'inscription", () => {
    expect(isGuestOnlyRoute("/login")).toBe(true);
    expect(isGuestOnlyRoute("/signup")).toBe(true);
    expect(isGuestOnlyRoute("/contact")).toBe(false);
  });
});

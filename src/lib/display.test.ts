import { describe, expect, it } from "vitest";
import { formatDate, getArticlePreview, getDisplayField, getDisplayName } from "./display";

describe("display", () => {
  it("normalise les valeurs affichables", () => {
    expect(getDisplayField({ name: "  Alice  " }, "name")).toBe("Alice");
    expect(getDisplayField({ count: 12 }, "count")).toBe("12");
    expect(getDisplayField({ active: true }, "active")).toBe("Oui");
    expect(getDisplayField({ empty: "   " }, "empty")).toBeNull();
  });

  it("construit le nom avec les meilleurs champs disponibles", () => {
    expect(getDisplayName({ first_name: "Alice", last_name: "Martin" })).toBe("Alice Martin");
    expect(getDisplayName({ username: "alice" })).toBe("alice");
    expect(getDisplayName({ email: "alice@example.com" })).toBe("alice@example.com");
    expect(getDisplayName(null)).toBe("Utilisateur");
  });

  it("choisit le premier contenu disponible pour l'aperçu d'un article", () => {
    expect(getArticlePreview({ excerpt: "Résumé", content: "Contenu" })).toBe("Résumé");
    expect(getArticlePreview({ content: "Contenu" })).toBe("Contenu");
    expect(getArticlePreview({})).toBe("Aucun extrait disponible.");
  });

  it("ignore les dates absentes ou invalides", () => {
    expect(formatDate(undefined)).toBeNull();
    expect(formatDate("date-invalide")).toBeNull();
  });
});

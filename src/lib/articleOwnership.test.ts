import { describe, expect, it } from "vitest";
import { canManageArticle, getAuthorName, isCurrentUserArticle } from "./articleOwnership";

describe("articleOwnership", () => {
  it("affiche le nom complet de l'auteur quand il est disponible", () => {
    expect(getAuthorName({ author: { first_name: "Alice", last_name: "Martin", username: "alice" } })).toBe(
      "Alice Martin",
    );
    expect(getAuthorName({ author: "Rédaction" })).toBe("Rédaction");
    expect(getAuthorName({})).toBeNull();
  });

  it("reconnaît le propriétaire malgré les différences de casse", () => {
    expect(
      isCurrentUserArticle(
        { author: { email: "ALICE@example.com" } },
        { email: "alice@example.com", is_active: true },
      ),
    ).toBe(true);
  });

  it("autorise un propriétaire actif et refuse un propriétaire inactif", () => {
    const article = { author_id: 42 };

    expect(canManageArticle(article, { id: 42, is_active: true })).toBe(true);
    expect(canManageArticle(article, { id: 42, is_active: false })).toBe(false);
  });

  it("autorise un administrateur actif sans exiger qu'il soit propriétaire", () => {
    expect(canManageArticle({ author_id: 42 }, { id: 7, is_active: true, is_staff: true })).toBe(true);
  });
});

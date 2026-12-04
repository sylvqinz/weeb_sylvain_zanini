import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ConfirmDialog from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it("expose son titre et son message comme une boîte de dialogue", () => {
    render(
      <ConfirmDialog
        title="Supprimer l'article"
        message="Cette action est irréversible."
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Supprimer l'article" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("Cette action est irréversible.")).toBeInTheDocument();
  });

  it("déclenche les actions de confirmation et d'annulation", async () => {
    const user = userEvent.setup();
    const handleCancel = vi.fn();
    const handleConfirm = vi.fn();
    render(
      <ConfirmDialog
        title="Confirmation"
        message="Voulez-vous continuer ?"
        cancelLabel="Retour"
        confirmLabel="Continuer"
        onCancel={handleCancel}
        onConfirm={handleConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Retour" }));
    await user.click(screen.getByRole("button", { name: "Continuer" }));

    expect(handleCancel).toHaveBeenCalledOnce();
    expect(handleConfirm).toHaveBeenCalledOnce();
  });
});

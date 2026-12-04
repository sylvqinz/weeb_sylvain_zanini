import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Button from "./Button";

describe("Button", () => {
  it("appelle son gestionnaire quand l'utilisateur clique", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Enregistrer</Button>);

    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(handleClick).toHaveBeenCalledOnce();
  });

  it("bloque l'interaction quand il est désactivé", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button onClick={handleClick} disabled>Supprimer</Button>);

    const button = screen.getByRole("button", { name: "Supprimer" });
    await user.click(button);

    expect(button).toBeDisabled();
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("rend un lien accessible quand une destination est fournie", () => {
    render(
      <MemoryRouter>
        <Button to="/signup">S'inscrire</Button>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "S'inscrire" })).toHaveAttribute("href", "/signup");
  });
});

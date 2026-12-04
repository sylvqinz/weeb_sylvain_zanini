import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TextField from "./TextField";

describe("TextField", () => {
  it("associe le libellé au champ et transmet la saisie", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(<TextField label="Email" type="email" onChange={handleChange} />);

    const field = screen.getByRole("textbox", { name: "Email" });
    await user.type(field, "alice@example.com");

    expect(field).toHaveAttribute("type", "email");
    expect(handleChange).toHaveBeenCalled();
  });

  it("affiche le message d'erreur fourni", () => {
    render(<TextField label="Email" error="Adresse email invalide" />);

    expect(screen.getByText("Adresse email invalide")).toBeInTheDocument();
  });

  it("rend une zone de texte multiligne accessible", () => {
    render(<TextField label="Message" multiline rows={5} />);

    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute("rows", "5");
  });
});

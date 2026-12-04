import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite"; // Importez tailwindcss

export default defineConfig({
  plugins: [
    tailwindcss(), // Ajoutez le plugin tailwindcss ici
    react(),
  ],
  base: "/",
  test: {
    environment: "jsdom",
    setupFiles: "./tests/setup.ts",
    restoreMocks: true,
  },
});

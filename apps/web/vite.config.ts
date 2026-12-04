import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // ws: the computer's screen goes through /api too.
    proxy: { "/api": { target: "http://127.0.0.1:8787", ws: true } },
  },
});

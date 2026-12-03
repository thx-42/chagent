import "./theme/app.css";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { router } from "./router.tsx";
import { applyThemeChoice, readThemeChoice } from "./theme/theme.ts";

applyThemeChoice(
  readThemeChoice(localStorage),
  document.documentElement,
  localStorage,
);

const root = document.getElementById("root");
if (!root) throw new Error("Ajoutez l’élément #root à la page.");
createRoot(root).render(<RouterProvider router={router} />);

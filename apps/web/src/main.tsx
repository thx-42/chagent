import "./theme/app.css";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { applyThemeChoice, readThemeChoice } from "./theme/theme.ts";

applyThemeChoice(
  readThemeChoice(localStorage),
  document.documentElement,
  localStorage,
);

const root = document.getElementById("root");
if (!root) throw new Error("Ajoutez l’élément #root à la page.");
createRoot(root).render(<App />);

import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("Ajoutez l’élément #root à la page.");
createRoot(root).render(<App />);

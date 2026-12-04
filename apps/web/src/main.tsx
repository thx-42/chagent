import "./lib/zod-csp.ts";
import "./theme/app.css";
import "./i18n/i18n.ts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { router } from "./router.tsx";
import { applyThemeChoice, readThemeChoice } from "./theme/theme.ts";

applyThemeChoice(
  readThemeChoice(localStorage),
  document.documentElement,
  localStorage,
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const root = document.getElementById("root");
if (!root) throw new Error("Add the #root element to index.html.");
createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);

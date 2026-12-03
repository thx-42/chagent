import { type Health, healthSchema } from "@chagent/shared";
import { useEffect, useState } from "react";
import { CatAvatar } from "./avatar/cat-avatar.tsx";

export function App() {
  const [health, setHealth] = useState<Health>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      const response = await fetch("/api/health", {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setHealth(healthSchema.parse(await response.json()));
    }

    checkHealth().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen bg-bg p-6 text-ink">
      <section className="max-w-md rounded-md border border-line bg-surface p-4 shadow-hard">
        <div className="flex items-center gap-3">
          <CatAvatar seed="chagent" kind="agent" size={40} />
          <h1 className="font-sans text-xl font-semibold">chagent</h1>
        </div>
        {failed ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            État du serveur indisponible. Vérifiez que le serveur fonctionne,
            puis rechargez la page.
          </p>
        ) : (
          <p role="status" className="mt-3 text-sm text-muted">
            {health
              ? "Le serveur fonctionne."
              : "Vérification de l’état du serveur…"}
          </p>
        )}
      </section>
    </main>
  );
}

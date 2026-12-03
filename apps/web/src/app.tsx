import { type Health, healthSchema } from "@chagent/shared";
import { useEffect, useState } from "react";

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
    <main>
      <h1>chagent</h1>
      {failed ? (
        <p role="alert">
          État du serveur indisponible. Vérifiez que le serveur fonctionne, puis
          rechargez la page.
        </p>
      ) : (
        <p role="status">
          {health
            ? "Le serveur fonctionne."
            : "Vérification de l’état du serveur…"}
        </p>
      )}
    </main>
  );
}

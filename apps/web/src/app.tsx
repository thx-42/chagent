import { type Health, healthSchema } from "@chagent/shared";
import { useEffect, useState } from "react";
import { Card, CardTitle } from "./ui/card.tsx";

export function HealthStatus() {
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
    <Card className="max-w-md">
      <CardTitle>État du serveur</CardTitle>
      {failed ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          État du serveur indisponible. Vérifiez que le serveur fonctionne, puis
          rechargez la page.
        </p>
      ) : (
        <p role="status" className="mt-2 text-sm text-muted">
          {health
            ? "Le serveur fonctionne."
            : "Vérification de l’état du serveur…"}
        </p>
      )}
    </Card>
  );
}

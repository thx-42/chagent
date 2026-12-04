import type { ChatgptLogin } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { BrandLogo } from "../models/brand-logo.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { errorText } from "./errors.ts";
import { useConnectClaude } from "./subscription-queries.ts";

/** A ChatGPT device-code login waiting for the person (D-041). */
export function PendingLogin({ login }: { login: ChatgptLogin }) {
  const [copyMessage, setCopyMessage] = useState<string>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(login.userCode);
      setCopyMessage("Code copié.");
    } catch (failure) {
      setCopyMessage(errorText(failure));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        1. Ouvre{" "}
        <a
          href={login.verificationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-semibold text-accent underline-offset-4 hover:underline"
        >
          {login.verificationUrl}
        </a>{" "}
        sur n'importe quel appareil.
      </p>
      <p className="text-sm">2. Connecte-toi, puis saisis ce code :</p>
      <div className="rounded-sm border-2 border-dashed border-accent bg-surface p-3 text-center font-mono text-2xl tracking-widest whitespace-nowrap">
        {login.userCode}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void copy()}>
          Copier le code
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            window.open(login.verificationUrl, "_blank", "noopener,noreferrer")
          }
        >
          Ouvrir la page
        </Button>
      </div>
      {copyMessage === undefined ? null : (
        <p className="text-xs text-muted">{copyMessage}</p>
      )}
      <p className="flex items-center gap-2 text-sm text-muted">
        <BrandLogo brand="openai" />
        En attente de ta connexion chez OpenAI…
      </p>
      <p className="border-l-4 border-human bg-surface px-3 py-2 text-sm">
        chagent ne voit jamais ton mot de passe. La connexion reste dans le
        volume du serveur : aucun agent ni computer ne peut la lire.
      </p>
    </div>
  );
}

function AnthropicWarning() {
  return (
    <p className="border-l-4 border-warn bg-surface px-3 py-2 text-sm">
      <span className="font-semibold text-warn">À savoir</span>
      <br />
      <BrandLogo brand="anthropic" /> Anthropic réserve l'abonnement à ses
      propres applications : utilisé ici, ton compte peut être suspendu. Pour
      des agents partagés avec d'autres, préfère une clé API.
    </p>
  );
}

function ClaudeForm({ workspaceId }: { workspaceId: string }) {
  const [token, setToken] = useState("");
  const connect = useConnectClaude(workspaceId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    connect.mutate(token, { onSuccess: () => setToken("") });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="claude-token" className="text-sm font-semibold">
        Jeton Claude
      </label>
      <Input
        id="claude-token"
        type="password"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="sk-ant-oat01-…"
        autoComplete="off"
        spellCheck={false}
      />
      <Button type="submit" disabled={connect.isPending || token.trim() === ""}>
        {connect.isPending ? "Vérification…" : "Vérifier et enregistrer"}
      </Button>
      {connect.error === null ? null : (
        <p role="alert" className="text-sm text-danger">
          {errorText(connect.error)}
        </p>
      )}
    </form>
  );
}

/** How to connect Claude: the warning, the command, the token (D-040). */
export function ClaudeSetup({ workspaceId }: { workspaceId: string }) {
  return (
    <div className="flex flex-col gap-3">
      <AnthropicWarning />
      <p className="text-sm">
        1. Sur ton Mac, dans un terminal où Claude Code est installé :
      </p>
      <pre className="overflow-x-auto rounded-sm bg-sunken px-3 py-2 font-mono text-xs">
        claude setup-token
      </pre>
      <p className="text-sm">
        2. Connecte-toi dans la page qui s'ouvre, puis colle ici le jeton
        affiché (valable un an) :
      </p>
      <ClaudeForm workspaceId={workspaceId} />
    </div>
  );
}

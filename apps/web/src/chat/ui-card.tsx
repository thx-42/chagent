import { A2uiSurface, MarkdownComponentContext } from "@a2ui/react";
import {
  type ActionPayload,
  MessageProcessor,
  type ProcessableMessagePayload,
} from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { messageSchema, type UiCard } from "@chagent/shared";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../lib/api.ts";
import { Markdown } from "./message-list.tsx";
import "./ui-card.css";

// The React package's own prop type avoids the zod 3 / zod 4 type clash.
type A2uiSurfaceModel = Parameters<typeof A2uiSurface>[0]["surface"];

function UiMarkdown({ markdown }: { markdown: string }) {
  return <Markdown text={markdown} />;
}

function payloadFor(
  card: UiCard,
  surfaceId: string,
): ProcessableMessagePayload {
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId,
        catalogId: basicCatalog.id,
        sendDataModel: true,
      },
    },
    {
      version: "1.0",
      updateComponents: { surfaceId, components: card.components },
    },
    {
      version: "1.0",
      // Once sent, the form shows what was sent.
      updateDataModel: {
        surfaceId,
        path: "/",
        value: { ...card.data, ...card.answer?.context },
      },
    },
  ];
}

type Built = { processor: MessageProcessor } | "failed" | undefined;

/** The A2UI processor of one card, made and disposed with the component. */
function useProcessor(
  card: UiCard,
  messageId: string,
  onAction: (payload: ActionPayload) => Promise<void>,
): Built {
  const [built, setBuilt] = useState<Built>(undefined);
  const actionRef = useRef(onAction);
  actionRef.current = onAction;
  useEffect(() => {
    const processor = new MessageProcessor([basicCatalog], (payload) =>
      actionRef.current(payload),
    );
    try {
      processor.processMessages(payloadFor(card, messageId));
    } catch {
      // Malformed components must not break the thread: the card says so.
      processor.dispose();
      setBuilt("failed");
      return undefined;
    }
    setBuilt({ processor });
    return () => processor.dispose();
  }, [card, messageId]);
  return built;
}

export function UiCardView({
  card,
  messageId,
}: {
  card: UiCard;
  messageId: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentAction, setSentAction] = useState<string | null>(null);

  const built = useProcessor(card, messageId, async (payload) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/messages/${messageId}/ui-action`, messageSchema, {
        body: { action: payload.name, context: payload.context },
      });
      setSentAction(payload.name);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "L’envoi a échoué. Réessayez dans un instant.",
      );
    } finally {
      setBusy(false);
    }
  });
  const processor = built === "failed" ? null : built?.processor;

  const sent = sentAction ?? card.answer?.action ?? null;

  if (processor === null) {
    return (
      <section className="mt-1">
        {card.title === undefined ? null : (
          <p className="mb-1 font-bold">{card.title}</p>
        )}
        <p className="text-sm text-muted">
          Cette interface n’a pas pu s’afficher.
        </p>
      </section>
    );
  }

  // web_core carries zod 3 while the app uses zod 4: the runtime surface is
  // the same, only the two packages' types cannot meet.
  const surface = processor?.model.getSurface(messageId) as unknown as
    | A2uiSurfaceModel
    | undefined;

  return (
    <section aria-busy={busy} className="mt-1">
      {card.title === undefined ? null : (
        <p className="mb-1 font-bold">{card.title}</p>
      )}
      <MarkdownComponentContext.Provider value={UiMarkdown}>
        {surface === undefined ? null : <A2uiSurface surface={surface} />}
      </MarkdownComponentContext.Provider>
      {error === null ? null : (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
      {sent === null ? null : (
        <p className="mt-1 text-xs text-muted">Envoyé : {sent}</p>
      )}
    </section>
  );
}

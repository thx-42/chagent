import type { AddOfficial, Official, RegistryDraft } from "@chagent/shared";
import { type ReactNode, useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "../../ui/input.tsx";
import { errorText } from "../errors.ts";
import { OfficialCard, OfficialForm } from "./catalog-official.tsx";
import { useAddOfficial, useOfficials } from "./catalog-queries.ts";
import { RegistrySection } from "./catalog-registry.tsx";

export type CatalogTabProps = {
  workspaceId: string;
  /** A registry server was chosen: the custom form opens, prefilled. */
  onDraft: (draft: RegistryDraft) => void;
};

/** Client secrets are only configured here; the service asks for this URL. */
function callbackUrl(): string {
  return `${window.location.origin}/api/mcp/oauth/callback`;
}

/** The small form and help shown under the grid for one chosen official. */
function PickingPane({
  picking,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  picking: Official;
  busy: boolean;
  error: unknown;
  onCancel: () => void;
  onSubmit: (input: AddOfficial) => void;
}) {
  const { t } = useTranslation("mcp");
  return (
    <div className="flex flex-col gap-3">
      <OfficialForm
        key={picking.id}
        official={picking}
        busy={busy}
        error={error}
        onCancel={onCancel}
        onSubmit={onSubmit}
      />
      {picking.id === "github" ? (
        <p className="text-sm text-muted">{t("catalog.help.github")}</p>
      ) : null}
      {picking.id === "google" ? (
        <p className="text-sm text-muted">{t("catalog.help.google")}</p>
      ) : null}
      {picking.needs === "client" || picking.needs === "token-or-client" ? (
        <p className="text-sm break-words text-muted">
          {t("catalog.help.callback", { url: callbackUrl() })}
        </p>
      ) : null}
    </div>
  );
}

/** Loading, error and the five-column grid of official servers. */
function OfficialGrid({
  shown,
  pending,
  error,
  onAdd,
}: {
  shown: Official[];
  pending: boolean;
  error: unknown;
  onAdd: (official: Official) => void;
}) {
  const { t } = useTranslation("mcp");
  return (
    <>
      {pending ? (
        <p className="text-sm text-muted">{t("catalog.loading")}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(error)}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {shown.map((official) => (
          <OfficialCard key={official.id} official={official} onAdd={onAdd} />
        ))}
      </div>
      {!pending && !error && shown.length === 0 ? (
        <p className="text-sm text-muted">{t("catalog.empty")}</p>
      ) : null}
    </>
  );
}

/** Add failure, and the OAuth follow-up after a successful add. */
function AddFeedback({
  error,
  needsOauth,
  title,
}: {
  error: unknown;
  needsOauth: boolean;
  title: string;
}) {
  const { t } = useTranslation("mcp");
  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {errorText(error)}
      </p>
    );
  }
  if (!needsOauth) return null;
  return (
    <p role="status" className="text-sm text-ok">
      {t("catalog.oauthHint", { server: title })}
    </p>
  );
}

/** The official section: heading, grid, feedback, then any picking form. */
function OfficialsSection({
  shown,
  pending,
  error,
  addError,
  needsOauth,
  title,
  onAdd,
  children,
}: {
  shown: Official[];
  pending: boolean;
  error: unknown;
  addError: unknown;
  needsOauth: boolean;
  title: string;
  onAdd: (official: Official) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("mcp");
  return (
    <section className="flex flex-col gap-3">
      <h4 className="font-sans text-lg font-semibold">
        {t("catalog.officials")}
      </h4>
      <OfficialGrid
        shown={shown}
        pending={pending}
        error={error}
        onAdd={onAdd}
      />
      <AddFeedback error={addError} needsOauth={needsOauth} title={title} />
      {children}
    </section>
  );
}

/** "Catalog": official servers first, then the public MCP registry. */
export function CatalogTab({ workspaceId, onDraft }: CatalogTabProps) {
  const { t } = useTranslation("mcp");
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState<Official>();
  const deferred = useDeferredValue(search);
  const officials = useOfficials(workspaceId);
  const add = useAddOfficial(workspaceId);
  const needle = search.trim().toLowerCase();
  const shown = (officials.data ?? []).filter(
    (official) =>
      needle === "" ||
      official.title.toLowerCase().includes(needle) ||
      official.id.toLowerCase().includes(needle),
  );
  const oauthHint = add.data?.servers.some(
    (server) => server.config.kind === "remote" && server.config.oauth,
  );
  const addedTitle =
    (officials.data ?? []).find((o) => o.id === add.variables?.id)?.title ??
    add.variables?.id ??
    "";
  const choose = (official: Official) => {
    add.reset();
    if (official.needs === "none" || official.needs === "oauth") {
      add.mutate({ id: official.id, input: {} });
    } else {
      setPicking(official);
    }
  };
  const submit = (input: AddOfficial, official: Official) => {
    add.mutate(
      { id: official.id, input },
      { onSuccess: () => setPicking(undefined) },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <Input
        type="search"
        aria-label={t("catalog.searchLabel")}
        placeholder={t("catalog.search")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <OfficialsSection
        shown={shown}
        pending={officials.isPending}
        error={officials.error}
        addError={add.error}
        needsOauth={oauthHint ?? false}
        title={addedTitle}
        onAdd={choose}
      >
        {picking ? (
          <PickingPane
            picking={picking}
            busy={add.isPending}
            error={add.error}
            onCancel={() => {
              add.reset();
              setPicking(undefined);
            }}
            onSubmit={(input) => submit(input, picking)}
          />
        ) : null}
      </OfficialsSection>

      <RegistrySection
        workspaceId={workspaceId}
        query={deferred.trim()}
        onDraft={onDraft}
      />
    </div>
  );
}

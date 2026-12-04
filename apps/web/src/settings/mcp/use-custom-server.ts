import { mcpServerConfigSchema, type RegistryDraft } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  buildMcpConfig,
  type CustomFormState,
  deriveMcpName,
  draftFieldValues,
  draftToForm,
  isFormReady,
} from "./custom-form.ts";
import { useCreateMcpServer, useTestMcp } from "./form-queries.ts";
import { useAllAgents, useConnectServer } from "./queries.ts";

/** The state and requests of the "Personnalisé" form. */
export function useCustomServerForm(
  workspaceId: string,
  draft: RegistryDraft | undefined,
  onAdded: () => void,
) {
  const { t } = useTranslation("mcp");
  const [form, setForm] = useState(() => draftToForm(draft));
  const [fieldValues, setFieldValues] = useState(() => draftFieldValues(draft));
  const [problem, setProblem] = useState<string>();
  const create = useCreateMcpServer(workspaceId);
  const test = useTestMcp(workspaceId);
  const connect = useConnectServer(workspaceId);
  const agents = useAllAgents(workspaceId);
  const [added, setAdded] = useState<string>();
  const change = (next: Partial<CustomFormState>) => {
    test.reset();
    setAdded(undefined);
    setForm((current) => ({ ...current, ...next }));
  };
  const name = deriveMcpName(form.title);
  const parsed = mcpServerConfigSchema.safeParse(
    buildMcpConfig(form, fieldValues),
  );
  const ready = isFormReady(form, fieldValues, draft);
  const oauth = form.kind === "remote" && form.auth === "oauth";

  function submit() {
    setProblem(undefined);
    if (!ready || !parsed.success) {
      setProblem(t("custom.invalid"));
      return;
    }
    create.mutate(
      { name, title: form.title.trim(), config: parsed.data, agents },
      {
        onSuccess: (server) => {
          if (oauth) connect.mutate(server.name);
          // Nothing typed stays on screen, secrets least of all.
          setForm(draftToForm(undefined));
          setFieldValues({});
          setAdded(server.title);
          test.reset();
          onAdded();
        },
      },
    );
  }

  function runTest() {
    setProblem(undefined);
    if (!parsed.success || parsed.data.kind !== "remote") {
      setProblem(t("custom.invalid"));
      return;
    }
    test.mutate(parsed.data);
  }

  return {
    form,
    change,
    added,
    name,
    fieldValues,
    setField: (key: string, value: string) =>
      setFieldValues((current) => ({ ...current, [key]: value })),
    ready,
    oauth,
    problem,
    error: create.error ?? test.error ?? connect.error,
    create,
    test,
    submit,
    runTest,
  };
}

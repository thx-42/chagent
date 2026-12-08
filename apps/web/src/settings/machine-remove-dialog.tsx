import type { Machine } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, NameField } from "../app-views/form-dialog.tsx";
import { useDeleteMachine } from "./machines-queries.ts";
import { machineRemoval, removalConfirmed } from "./vm-hours-model.ts";

/** Deleting a provider's server needs its name typed back: it is destroyed there. */
export function RemoveMachineDialog({
  machine,
  onClose,
}: {
  machine: Machine;
  onClose: () => void;
}) {
  const { t } = useTranslation("settings");
  const remove = useDeleteMachine();
  const [typed, setTyped] = useState("");
  const typedBack = machineRemoval(machine) === "typed";
  return (
    <FormDialog
      title={t("machines.remove.title", { name: machine.name })}
      submitLabel={t("machines.remove.submit")}
      danger
      canSubmit={removalConfirmed(machine, typed)}
      state={remove}
      onSubmit={() => remove.mutate(machine.id, { onSuccess: onClose })}
      onClose={onClose}
    >
      {typedBack ? (
        <>
          <p className="t2 text-sm">{t("machines.remove.provider")}</p>
          <NameField
            label={t("machines.remove.confirm")}
            value={typed}
            onChange={setTyped}
            maxLength={100}
          />
        </>
      ) : null}
    </FormDialog>
  );
}

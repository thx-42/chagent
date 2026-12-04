import { createThreadSchema, threadSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";

export function NewDmThreadForm({
  workspaceId,
  channelId,
}: {
  workspaceId: string;
  channelId: string;
}) {
  const [title, setTitle] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value: string) =>
      api(
        `/api/channels/${encodeURIComponent(channelId)}/threads`,
        threadSchema,
        { body: createThreadSchema.parse({ title: value }) },
      ),
    onSuccess: async (thread) => {
      setTitle("");
      await queryClient.invalidateQueries({ queryKey: ["dms"] });
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId, threadId: thread.id },
      });
    },
  });

  return (
    <details className="flex-none border-b border-line px-4 py-1">
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted">
        Nouveau fil
      </summary>
      <form
        className="flex items-center gap-2 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim() !== "") mutation.mutate(title);
        }}
      >
        <label htmlFor="new-dm-thread-title" className="sr-only">
          Titre du nouveau fil
        </label>
        <Input
          id="new-dm-thread-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          placeholder="Titre du fil"
          autoComplete="off"
          className="min-h-8 font-normal"
        />
        <Button
          type="submit"
          variant="secondary"
          size="md"
          className="min-h-8 px-3"
          disabled={mutation.isPending || title.trim() === ""}
        >
          Créer
        </Button>
        {mutation.error === null ? null : (
          <p role="alert" className="text-xs text-danger">
            {mutation.error.message}
          </p>
        )}
      </form>
    </details>
  );
}

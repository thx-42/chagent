/** What stands for a workspace: its photo, else its letter or emoji. */
export function WorkspaceFace({
  workspace,
}: {
  workspace: {
    name: string;
    icon?: string | undefined;
    avatarUrl?: string | null | undefined;
  };
}) {
  return workspace.avatarUrl ? (
    <img
      src={workspace.avatarUrl}
      alt=""
      className="absolute inset-0 size-full object-cover"
    />
  ) : (
    (workspace.icon ?? workspace.name.slice(0, 1).toUpperCase())
  );
}

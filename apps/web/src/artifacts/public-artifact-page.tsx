import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "../lib/api.ts";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { type PublicArtifact, usePublicArtifact } from "./queries.ts";

const badge =
  "rounded-sm border border-line bg-surface px-2 py-1 font-mono text-xs text-muted no-underline";

function Refused({ error }: { error: Error }) {
  const { t } = useTranslation("artifacts");
  const signIn = error instanceof ApiError && error.status === 401;
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6">
      <div className="grid max-w-sm justify-items-center gap-3 text-center">
        <p>{signIn ? t("public.signIn") : t("public.notFound")}</p>
        {signIn ? (
          <Link
            to="/login"
            className="rounded-md border border-accent bg-accent px-4 py-2 text-sm font-semibold text-accent-ink no-underline"
          >
            {t("public.signInAction")}
          </Link>
        ) : null}
      </div>
    </main>
  );
}

/** The way back into chagent, for a member: the conversation it was born in. */
function OpenInApp({ shown }: { shown: PublicArtifact }) {
  const { t } = useTranslation("artifacts");
  const place = shown.place;
  if (place === null) return null;
  return place.threadId === null ? (
    <Link
      to="/w/$workspaceId/artifacts"
      params={{ workspaceId: place.workspaceId }}
      className={badge}
    >
      {t("public.openInApp")}
    </Link>
  ) : (
    <Link
      to="/w/$workspaceId/t/$threadId"
      params={{ workspaceId: place.workspaceId, threadId: place.threadId }}
      search={{ artifact: shown.artifact.id }}
      className={badge}
    >
      {t("public.openInApp")}
    </Link>
  );
}

/**
 * `/a/<slug>` (D-120): the artifact alone, full screen, without chagent's
 * interface around it; a visitor needs no account for a public one.
 */
export function PublicArtifactPage({ slug }: { slug: string }) {
  const { t } = useTranslation("artifacts");
  const query = usePublicArtifact(slug);
  if (query.error) return <Refused error={query.error} />;
  const shown = query.data;
  if (shown === undefined) {
    return <p className="p-4 text-sm text-muted">{t("panel.loading")}</p>;
  }
  return (
    <main className="relative flex h-dvh flex-col">
      <title>{shown.artifact.title}</title>
      <ArtifactPreview
        view={shown}
        signedIn={shown.signedIn}
        member={shown.place !== null}
      />
      <div className="absolute right-3 bottom-3 flex items-center gap-2">
        <OpenInApp shown={shown} />
        <span className={badge}>{t("public.made")}</span>
      </div>
    </main>
  );
}

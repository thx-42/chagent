import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "../lib/api.ts";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { usePublicArtifact } from "./queries.ts";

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
    <main className="flex h-dvh flex-col">
      <title>{shown.artifact.title}</title>
      <ArtifactPreview
        view={shown}
        signedIn={shown.signedIn}
        member={shown.place !== null}
      />
    </main>
  );
}

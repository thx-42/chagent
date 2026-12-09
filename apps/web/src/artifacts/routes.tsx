import { type AnyRoute, createRoute, useParams } from "@tanstack/react-router";
import { ArtifactsPage } from "./artifacts-page.tsx";
import { PublicArtifactPage } from "./public-artifact-page.tsx";

function ArtifactsRoute() {
  const { workspaceId } = useParams({ strict: false });
  if (workspaceId === undefined) return null;
  return <ArtifactsPage workspaceId={workspaceId} />;
}

function PublicArtifactRoute() {
  const { slug } = useParams({ strict: false });
  if (slug === undefined) return null;
  return <PublicArtifactPage slug={slug} />;
}

/** The artifacts' list, inside the app: a session is required. */
export function artifactsRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/w/$workspaceId/artifacts",
    component: ArtifactsRoute,
  });
}

/** `/a/<slug>`: outside the app, since a public artifact needs no account. */
export function publicArtifactRoute<Parent extends AnyRoute>(parent: Parent) {
  return createRoute({
    getParentRoute: () => parent,
    path: "/a/$slug",
    component: PublicArtifactRoute,
  });
}

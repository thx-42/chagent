import { ArtifactFrame } from "./artifact-frame.tsx";
import type { PageProblem } from "./bridge-host.ts";
import { DesignCanvas } from "./design-canvas.tsx";
import type { Previewable } from "./queries.ts";

/** An app in its frame, or a design on its canvas. */
export function ArtifactPreview({
  view,
  signedIn,
  member = signedIn,
  editVersion,
  onProblem,
}: {
  view: Previewable;
  signedIn: boolean;
  member?: boolean;
  /** A design's latest version, shown and open to hand changes (D-126). */
  editVersion?: number | undefined;
  onProblem?: (problem: PageProblem) => void;
}) {
  if (view.artifact.kind === "design") {
    return (
      <DesignCanvas
        view={view}
        signedIn={signedIn}
        member={member}
        editVersion={editVersion}
      />
    );
  }
  return (
    <div className="min-h-0 flex-1 bg-sunken">
      <ArtifactFrame
        // A new version is a new page: the frame starts over.
        key={view.contentUrl}
        src={view.contentUrl}
        slug={view.artifact.slug}
        title={view.artifact.title}
        signedIn={signedIn}
        {...(onProblem && { onProblem })}
      />
    </div>
  );
}

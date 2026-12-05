import { createContext, type ReactNode, useContext } from "react";

/** What an editable comment or group label needs from the canvas. */
export type AnnotationActions = {
  editingCommentId: string | undefined;
  startCommentEdit: (id: string) => void;
  commitComment: (id: string, text: string) => void;
  renameGroup: (id: string, label: string) => void;
};

const AnnotationActionsContext = createContext<AnnotationActions | undefined>(
  undefined,
);

export function AnnotationActionsProvider({
  actions,
  children,
}: {
  actions: AnnotationActions;
  children: ReactNode;
}) {
  return (
    <AnnotationActionsContext.Provider value={actions}>
      {children}
    </AnnotationActionsContext.Provider>
  );
}

export function useAnnotationActions(): AnnotationActions | undefined {
  return useContext(AnnotationActionsContext);
}

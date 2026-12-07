import { describe, expect, it } from "vitest";
import { checklistCount, toggleChecklistItem } from "./board.ts";

const description = `Préparer le départ.

- [x] Réserver le vol
- [ ] Remplir le formulaire
  - [ ] Motif du séjour
* [X] Passeport

Une ligne avec [ ] n'est pas une case.`;

describe("card checklist", () => {
  it("counts ticked and open items, nested ones included", () => {
    expect(checklistCount(description)).toEqual({ done: 2, total: 4 });
    expect(checklistCount("Rien à cocher")).toEqual({ done: 0, total: 0 });
  });

  it("toggles only the n-th item", () => {
    const ticked = toggleChecklistItem(description, 2);
    expect(ticked).toContain("  - [x] Motif du séjour");
    expect(checklistCount(ticked)).toEqual({ done: 3, total: 4 });
    const unticked = toggleChecklistItem(description, 0);
    expect(unticked).toContain("- [ ] Réserver le vol");
    expect(toggleChecklistItem(description, 9)).toBe(description);
  });
});

import { expect, test } from "vitest";
import { noteFolders, notePath } from "./note-path.ts";

test("a folder and a name make a path, loose slashes forgiven", () => {
  expect(notePath(" /Voyages//Asie/ ", " Thaïlande ")).toBe(
    "Voyages/Asie/Thaïlande",
  );
  expect(notePath("", "Idées")).toBe("Idées");
});

test("lists the folders in use, parents included", () => {
  expect(noteFolders(["a/b/note", "idées", "a/autre"])).toEqual(["a", "a/b"]);
});

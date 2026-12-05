import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { folderComputers } from "../computers/testing.ts";
import { type ComputerToolName, runComputerTool } from "./computer-tools.ts";

let root: string;
let computers: ReturnType<typeof folderComputers>;
const file = (name: string) => join(root, "moka", name);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "chagent-tools-"));
  computers = folderComputers(root);
  await computers.writeFile("moka", {
    path: "notes.txt",
    content: "un\ndeux\ntrois\ndeux\n",
  });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function call(toolName: ComputerToolName, input: unknown) {
  return runComputerTool(computers, "moka", { toolName, input }, "fr");
}

test("read_file returns only the lines asked for", async () => {
  const read = await call("read_file", {
    path: "notes.txt",
    offset: 2,
    limit: 2,
  });
  expect(read.forModel).toBe("(Lignes 2 à 3 sur 4.)\ndeux\ntrois");
});

test("edit_file replaces a passage that appears once", async () => {
  const edited = await call("edit_file", {
    path: "notes.txt",
    oldText: "trois",
    newText: "3 $& 3",
  });
  expect(edited.failed).toBe(false);
  expect(await readFile(file("notes.txt"), "utf8")).toBe(
    "un\ndeux\n3 $& 3\ndeux\n",
  );
});

test("edit_file leaves the file alone when the passage is ambiguous or absent", async () => {
  for (const oldText of ["deux", "quatre"]) {
    const edited = await call("edit_file", {
      path: "notes.txt",
      oldText,
      newText: "x",
    });
    expect(edited.failed).toBe(true);
  }
  expect(await readFile(file("notes.txt"), "utf8")).toBe(
    "un\ndeux\ntrois\ndeux\n",
  );
  await call("edit_file", {
    path: "notes.txt",
    oldText: "deux",
    newText: "2",
    replaceAll: true,
  });
  expect(await readFile(file("notes.txt"), "utf8")).toBe("un\n2\ntrois\n2\n");
});

test("edit_file refuses a file that is not text", async () => {
  const bytes = Buffer.from([0x61, 0xff, 0x62]);
  await writeFile(file("data.bin"), bytes);
  const edited = await call("edit_file", {
    path: "data.bin",
    oldText: "a",
    newText: "z",
  });
  expect(edited.failed).toBe(true);
  expect(await readFile(file("data.bin"))).toEqual(bytes);
});

test("python runs the script from the folder asked, then removes it", async () => {
  await computers.writeFile("moka", {
    path: "mon dossier/outil.py",
    content: "def double(n):\n    return n * 2\n",
  });
  const ran = await call("python", {
    code: "import outil\nprint(outil.double(21), 'l\\'été $HOME')",
    cwd: "mon dossier",
  });
  expect(ran.forModel).toContain("42 l'été $HOME");
  expect(ran.exitCode).toBe(0);
  expect(await readdir(file(".cache/chagent"))).toEqual([]);
});

test("python reports an exception with its exit code", async () => {
  const ran = await call("python", { code: "raise ValueError('non')" });
  expect(ran.failed).toBe(true);
  expect(ran.forModel).toContain("ValueError: non");
});

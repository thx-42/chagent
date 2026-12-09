import type { ProjectStarter } from "@chagent/shared";
import { shellQuote } from "./project-clone.ts";

const ignore = (...lines: string[]) => `${lines.join("\n")}\n`;

/**
 * What each language starts a blank project with (D-182): its tools for `mise`
 * where the image does not already carry them, and a program that builds and
 * runs with the commands « Lancer » and « Vérifier » already guess (D-173).
 */
export const starterFiles: Record<ProjectStarter, Record<string, string>> = {
  web: {
    "mise.toml": '[tools]\nnode = "22"\n',
    "package.json": `${JSON.stringify(
      {
        name: "app",
        private: true,
        type: "module",
        scripts: { dev: "vite", build: "vite build" },
        devDependencies: { vite: "^7.0.0" },
      },
      null,
      2,
    )}\n`,
    "index.html":
      '<!doctype html>\n<html lang="fr">\n  <head><meta charset="utf-8" /><title>app</title></head>\n  <body><div id="app"></div><script type="module" src="/src/main.js"></script></body>\n</html>\n',
    "src/main.js": 'document.querySelector("#app").textContent = "Bonjour";\n',
    ".gitignore": ignore("node_modules", "dist"),
  },
  python: {
    "mise.toml": '[tools]\npython = "3.13"\n',
    "main.py": 'print("Bonjour")\n',
    ".gitignore": ignore("__pycache__", ".venv"),
  },
  rust: {
    "mise.toml": '[tools]\nrust = "stable"\n',
    "Cargo.toml":
      '[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\n',
    "src/main.rs": 'fn main() {\n    println!("Bonjour");\n}\n',
    ".gitignore": ignore("target"),
  },
  c: {
    "CMakeLists.txt":
      "cmake_minimum_required(VERSION 3.20)\nproject(app C)\nadd_executable(app main.c)\n",
    "main.c":
      '#include <stdio.h>\n\nint main(void) {\n  puts("Bonjour");\n  return 0;\n}\n',
    ".gitignore": ignore("build"),
  },
  go: {
    "mise.toml": '[tools]\ngo = "latest"\n',
    "go.mod": "module app\n\ngo 1.23\n",
    "main.go":
      'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Bonjour")\n}\n',
    ".gitignore": ignore("app"),
  },
};

/**
 * Writes the starter into a folder that holds nothing but `.git`, then makes
 * the first commit: a branch of its own, for a session, needs one (D-172).
 * Any other folder is left exactly as it is.
 */
export function starterScript(starter: ProjectStarter): string {
  const files = Object.entries(starterFiles[starter]);
  return [
    `[ -z "$(ls -A | grep -v '^\\.git$')" ] || exit 0`,
    ...files.flatMap(([path, content]) => [
      `mkdir -p "$(dirname ${shellQuote(path)})"`,
      `printf %s ${shellQuote(content)} > ${shellQuote(path)}`,
    ]),
    "git add -A",
    "git -c user.name=chagent -c user.email=chagent@localhost commit -qm 'Départ'",
  ].join("\n");
}

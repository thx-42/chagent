import { expect, test } from "vitest";
import { parseProblems } from "./problems-parse.ts";

test("reads tsc's plain and pretty outputs, with continued messages", () => {
  const plain = [
    "src/booking/Reservation.tsx(12,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    "/workspace/src/api.ts(3,10): error TS2345: Argument of type 'Slot' is not assignable to parameter of type 'Day'.",
    "  Property 'date' is missing in type 'Slot' but required in type 'Day'.",
    "Found 2 errors in 2 files.",
  ].join("\n");
  const pretty = [
    "\u001b[96msrc/TimeSlots.tsx\u001b[0m:\u001b[93m4\u001b[0m:\u001b[93m9\u001b[0m - \u001b[91merror\u001b[0m\u001b[90m TS6133: \u001b[0m'unused' is declared but its value is never read.",
    "",
    "\u001b[7m4\u001b[0m const unused = 1;",
    "\u001b[7m \u001b[0m \u001b[91m        ~~~~~~\u001b[0m",
  ].join("\n");

  expect(parseProblems(plain).problems).toEqual([
    {
      path: "src/booking/Reservation.tsx",
      line: 12,
      column: 7,
      severity: "error",
      message: "Type 'string' is not assignable to type 'number'. (TS2322)",
      source: "tsc",
    },
    {
      path: "src/api.ts",
      line: 3,
      column: 10,
      severity: "error",
      message:
        "Argument of type 'Slot' is not assignable to parameter of type 'Day'. (TS2345)\nProperty 'date' is missing in type 'Slot' but required in type 'Day'.",
      source: "tsc",
    },
  ]);
  expect(parseProblems(pretty).problems).toEqual([
    {
      path: "src/TimeSlots.tsx",
      line: 4,
      column: 9,
      severity: "error",
      message: "'unused' is declared but its value is never read. (TS6133)",
      source: "tsc",
    },
  ]);
});

test("reads ESLint's stylish and unix formats", () => {
  const stylish = [
    "",
    "/workspace/src/App.tsx",
    "   3:10  error    'useMemo' is defined but never used  @typescript-eslint/no-unused-vars",
    "  14:5   warning  Unexpected console statement         no-console",
    "",
    "/workspace/src/main.tsx",
    "  1:1  error  Parsing error: Unexpected token",
    "",
    "✖ 3 problems (2 errors, 1 warning)",
  ].join("\n");
  const unix = [
    "/workspace/src/App.tsx:14:5: Unexpected console statement. [Warning/no-console]",
    "src/main.tsx:2:1: 'React' is not defined. [Error/no-undef]",
    "",
    "2 problems",
  ].join("\n");

  expect(
    parseProblems(stylish).problems.map((p) => [
      p.path,
      p.line,
      p.column,
      p.severity,
      p.message,
    ]),
  ).toEqual([
    [
      "src/App.tsx",
      3,
      10,
      "error",
      "'useMemo' is defined but never used (@typescript-eslint/no-unused-vars)",
    ],
    [
      "src/App.tsx",
      14,
      5,
      "warning",
      "Unexpected console statement (no-console)",
    ],
    ["src/main.tsx", 1, 1, "error", "Parsing error: Unexpected token"],
  ]);
  expect(parseProblems(unix).problems).toEqual([
    {
      path: "src/App.tsx",
      line: 14,
      column: 5,
      severity: "warning",
      message: "Unexpected console statement. (no-console)",
      source: "eslint",
    },
    {
      path: "src/main.tsx",
      line: 2,
      column: 1,
      severity: "error",
      message: "'React' is not defined. (no-undef)",
      source: "eslint",
    },
  ]);
});

test("reads Biome's diagnostics, whose message follows the header", () => {
  const biome = [
    "src/booking/Reservation.tsx:8:9 lint/correctness/noUnusedVariables  FIXABLE  ━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "  ! This variable is unused.",
    "  ",
    "     7 │ export function Reservation() {",
    "   > 8 │   const total = 0;",
    "       │         ^^^^^",
    "",
    "src/api.ts:1:1 lint/style/useImportType ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "  ✖ All these imports are only used as types.",
    "",
    "src/api.ts format ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "  ✖ Formatter would have printed the following content:",
    "",
    "Checked 12 files in 4ms. No fixes applied.",
    "Found 2 errors.",
  ].join("\n");

  expect(parseProblems(biome).problems).toEqual([
    {
      path: "src/booking/Reservation.tsx",
      line: 8,
      column: 9,
      severity: "warning",
      message: "This variable is unused. (lint/correctness/noUnusedVariables)",
      source: "biome",
    },
    {
      path: "src/api.ts",
      line: 1,
      column: 1,
      severity: "error",
      message:
        "All these imports are only used as types. (lint/style/useImportType)",
      source: "biome",
    },
  ]);
});

test("reads rustc's short form, with the error code at the end", () => {
  const cargo = [
    "    Checking app v0.1.0 (/workspace)",
    "src/main.rs:4:13: error[E0308]: mismatched types",
    "src/lib.rs:2:9: warning: unused variable: `x`",
    'error: could not compile `app` (bin "app") due to 1 previous error',
  ].join("\n");

  expect(parseProblems(cargo).problems).toEqual([
    {
      path: "src/main.rs",
      line: 4,
      column: 13,
      severity: "error",
      message: "mismatched types (E0308)",
      source: "rustc",
    },
    {
      path: "src/lib.rs",
      line: 2,
      column: 9,
      severity: "warning",
      message: "unused variable: `x`",
      source: "rustc",
    },
  ]);
});

test("reads go vet and go build, whose lines have no error word", () => {
  const vet = [
    "# example.com/app",
    "./main.go:5:2: declared and not used: x",
    "vet: ./main.go:7:6: unreachable code",
  ].join("\n");

  expect(parseProblems(vet).problems).toEqual([
    {
      path: "main.go",
      line: 5,
      column: 2,
      severity: "error",
      message: "declared and not used: x",
      source: "go",
    },
    {
      path: "main.go",
      line: 7,
      column: 6,
      severity: "error",
      message: "unreachable code",
      source: "go",
    },
  ]);
  expect(
    parseProblems("main.go:3:1: syntax error: unexpected EOF").problems,
  ).toEqual([
    {
      path: "main.go",
      line: 3,
      column: 1,
      severity: "error",
      message: "syntax error: unexpected EOF",
      source: "go",
    },
  ]);
});

test("reads the generic form and keeps 500 problems at most", () => {
  const generic = [
    "./src/main.c:10:3: warning: unused variable 'x' [-Wunused-variable]",
    "/workspace/lib/util.c:2:1: error: expected ';' before '}' token",
  ].join("\n");
  expect(parseProblems(generic).problems).toEqual([
    {
      path: "src/main.c",
      line: 10,
      column: 3,
      severity: "warning",
      message: "unused variable 'x' [-Wunused-variable]",
      source: "check",
    },
    {
      path: "lib/util.c",
      line: 2,
      column: 1,
      severity: "error",
      message: "expected ';' before '}' token",
      source: "check",
    },
  ]);

  const many = Array.from(
    { length: 600 },
    (_, i) => `src/a.ts(${i + 1},1): error TS1005: ';' expected.`,
  ).join("\n");
  const read = parseProblems(many);
  expect(read.problems).toHaveLength(500);
  expect(read.truncated).toBe(true);
  expect(parseProblems("All good.").problems).toEqual([]);
});

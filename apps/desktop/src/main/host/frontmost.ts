import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** AppleScript with its values passed as arguments: an app's name is never code. */
async function osascript(
  lines: string[],
  args: string[] = [],
): Promise<string> {
  const script = lines.flatMap((line) => ["-e", line]);
  const { stdout } = await run("osascript", [...script, ...args], {
    timeout: 5000,
  });
  return stdout.trim();
}

/** The app in front, such as "Numbers". */
export function frontmostApp(): Promise<string> {
  return osascript([
    'tell application "System Events" to get name of first application process whose frontmost is true',
  ]);
}

/** Brings an app to the front. */
export async function activate(app: string): Promise<void> {
  await osascript(
    ["on run argv", "tell application (item 1 of argv) to activate", "end run"],
    [app],
  );
}

export type Bounds = { x: number; y: number; width: number; height: number };

/** Where the app's front window is, in screen points. */
export async function frontWindowBounds(app: string): Promise<Bounds> {
  const answer = await osascript(
    [
      "on run argv",
      'tell application "System Events" to tell application process (item 1 of argv)',
      "set {x, y} to position of front window",
      "set {w, h} to size of front window",
      "end tell",
      'return (x as text) & "," & (y as text) & "," & (w as text) & "," & (h as text)',
      "end run",
    ],
    [app],
  );
  const [x = 0, y = 0, width = 0, height = 0] = answer
    .split(",")
    .map((part) => Number(part.trim()));
  return { x, y, width, height };
}

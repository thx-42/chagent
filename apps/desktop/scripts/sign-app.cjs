// electron-builder afterPack hook (D-199): signs the app with our self-signed
// "chagent" certificate when the release provides it. Same identity every
// version, so macOS keeps the Microphone, Screen Recording and Accessibility
// permissions across updates (D-194). A local build stays unsigned.
//
// Before that, it puts chagent's own server in the app (D-201), from
// scripts/stage-server.ts: electron-builder never copies a node_modules folder
// into the resources, so it is copied here, symlinks as they are.
const { execFileSync } = require("node:child_process");
const { cpSync, existsSync } = require("node:fs");
const { join } = require("node:path");

exports.default = async function signApp(context) {
  const app = join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );
  const server = join(__dirname, "..", ".stage-server");
  if (!existsSync(server)) {
    throw new Error("Stage the server first: node scripts/stage-server.ts");
  }
  cpSync(server, join(app, "Contents", "Resources", "server"), {
    recursive: true,
    verbatimSymlinks: true,
  });
  const identity = process.env.CHAGENT_SIGN_IDENTITY;
  if (!identity || context.electronPlatformName !== "darwin") return;
  execFileSync("codesign", ["--force", "--deep", "--sign", identity, app], {
    stdio: "inherit",
  });
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
    stdio: "inherit",
  });
};

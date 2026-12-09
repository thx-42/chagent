// electron-builder afterPack hook (D-199): signs the app with our self-signed
// "chagent" certificate when the release provides it. Same identity every
// version, so macOS keeps the Microphone, Screen Recording and Accessibility
// permissions across updates (D-194). A local build stays unsigned.
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");

exports.default = async function signApp(context) {
  const identity = process.env.CHAGENT_SIGN_IDENTITY;
  if (!identity || context.electronPlatformName !== "darwin") return;
  const app = join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );
  execFileSync("codesign", ["--force", "--deep", "--sign", identity, app], {
    stdio: "inherit",
  });
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
    stdio: "inherit",
  });
};

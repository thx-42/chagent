import type { StripStatus } from "../main/strip-status.ts";
import { drawCat } from "./pixel-art.ts";

declare global {
  interface Window {
    strip: { onStatus(listener: (status: StripStatus) => void): void };
  }
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`strip.html has no #${id}`);
  return element;
}

const cat = byId("cat");
if (cat instanceof HTMLCanvasElement) drawCat(cat, 1);

window.strip.onStatus((status) => {
  byId("host").textContent = status.host;
  byId("label").textContent = status.label;
  byId("dot").classList.toggle("on", status.online);
});

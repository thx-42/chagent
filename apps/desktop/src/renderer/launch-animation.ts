import { bayer, catCells, catColors, roundRect } from "./pixel-art.ts";

const clamp = (v: number) => (v < 0 ? 0 : Math.min(v, 1));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;

type WordPoint = { x: number; y: number; letter: number; t: number };

/**
 * The launch animation of the mockup (docs/maquettes/v1.1/Mac-lancement), driven
 * by real events: the intro plays once, the status follows the connection,
 * and the cat leaves for the app's rail when the instance is ready.
 */
export class LaunchAnimation {
  readonly #canvas: HTMLCanvasElement;
  readonly #first: boolean;
  readonly #reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  #start = performance.now();
  #statusAt: number | undefined;
  #readyAt: number | undefined;
  #lines: string[] = [];
  #readyLabel = "";
  #word: WordPoint[] = [];
  #wordImage: HTMLCanvasElement | undefined;
  #frame = 0;
  #onLeft: (() => void) | undefined;

  constructor(canvas: HTMLCanvasElement, first: boolean) {
    this.#canvas = canvas;
    this.#first = first;
    this.#buildWord();
    void document.fonts.ready.then(() => this.#buildWord());
    const loop = (now: number) => {
      this.#draw(now);
      this.#frame = requestAnimationFrame(loop);
    };
    this.#frame = requestAnimationFrame(loop);
  }

  /** Seconds since the animation started. */
  #time(now: number): number {
    return (now - this.#start) / 1000;
  }

  /** When the intro (pixel, wave, cat, name) is over, in seconds. */
  get introLength(): number {
    return this.#first && !this.#reduced ? 3 : 0;
  }

  /** Shows the connection lines under the name, one after the other. */
  connecting(lines: string[], readyLabel: string): void {
    this.#lines = lines;
    this.#readyLabel = readyLabel;
    this.#statusAt = Math.max(this.#time(performance.now()), this.introLength);
  }

  /** Replaces the lines with one that changes, such as a download's progress. */
  say(line: string): void {
    this.#lines = [line];
  }

  /** The instance is loaded: "Ready", then the cat leaves for the app. */
  ready(onLeft: () => void): void {
    this.#readyAt = this.#time(performance.now());
    this.#onLeft = onLeft;
  }

  stop(): void {
    cancelAnimationFrame(this.#frame);
  }

  #buildWord(): void {
    const off = document.createElement("canvas");
    off.width = 420;
    off.height = 90;
    const g = off.getContext("2d");
    if (!g) return;
    g.fillStyle = "#ededef";
    g.font = "600 64px Geist, Inter, system-ui, sans-serif";
    g.textBaseline = "middle";
    const text = "chagent";
    const x0 = (420 - g.measureText(text).width) / 2;
    g.fillText(text, x0, 46);
    const edges = [...Array(text.length + 1).keys()].map(
      (i) => x0 + g.measureText(text.slice(0, i)).width,
    );
    const data = g.getImageData(0, 0, 420, 90).data;
    const points: WordPoint[] = [];
    for (let y = 0; y < 90; y += 3) {
      for (let x = 0; x < 420; x += 3) {
        if ((data[(y * 420 + x) * 4 + 3] ?? 0) <= 110) continue;
        let letter = 0;
        while (letter < text.length - 1 && x > (edges[letter + 1] ?? 0))
          letter++;
        const t = bayer[((y / 3) % 4) * 4 + ((x / 3) % 4)] ?? 0;
        points.push({ x, y, letter, t });
      }
    }
    this.#word = points;
    this.#wordImage = off;
  }

  /** How far the cat has gone towards the app (0 to 1). */
  #leave(t: number): number {
    if (this.#readyAt === undefined) return 0;
    return ease((t - this.#readyAt - 0.45) / 0.7);
  }

  #draw(now: number): void {
    const t = this.#reduced ? Math.max(this.#time(now), 6) : this.#time(now);
    const width = this.#canvas.clientWidth;
    const height = this.#canvas.clientHeight;
    const ratio = devicePixelRatio || 1;
    if (this.#canvas.width !== width * ratio) {
      this.#canvas.width = width * ratio;
      this.#canvas.height = height * ratio;
    }
    const g = this.#canvas.getContext("2d");
    if (!g) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const leave = this.#leave(t);
    if (leave >= 1 && this.#onLeft) {
      const done = this.#onLeft;
      this.#onLeft = undefined;
      done();
    }
    this.#scene(g, width, height, this.#first ? t : t + 3, leave);
  }

  #scene(
    g: CanvasRenderingContext2D,
    W: number,
    H: number,
    t: number,
    leave: number,
  ): void {
    const cx = W / 2;
    const cy = H / 2 - 58;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#08090d";
    g.globalAlpha = 1 - leave;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
    const radius = ease((t - 0.5) / 1.9) * Math.max(W, H) * 0.8;
    this.#field(g, W, H, cx, cy, radius, t, leave);
    if (t < 0.6) {
      if (Math.floor(t * 8) % 2 === 0) {
        g.fillStyle = "#c5cfff";
        g.fillRect(cx - 3, cy - 3, 6, 6);
      }
      return;
    }
    this.#cat(g, cx, cy, t, leave);
    const gone = clamp(1 - leave * 2.5);
    this.#wordmark(
      g,
      cx,
      cy + 140,
      (i) => ease((t - 2 - i * 0.09) / 0.45),
      gone,
    );
    this.#status(g, cx, cy + 212, gone);
  }

  #field(
    g: CanvasRenderingContext2D,
    W: number,
    H: number,
    cx: number,
    cy: number,
    R: number,
    t: number,
    leave: number,
  ): void {
    if (R <= 0 || leave >= 1) return;
    for (let y = 2; y < H; y += 6) {
      for (let x = 2; x < W; x += 6) {
        const d = Math.hypot(x - cx, (y - cy) * 1.25);
        if (d > R + 30) continue;
        const glow = Math.max(0, 1 - d / 520) * 0.85;
        const ring = Math.max(0, 1 - Math.abs(d - R) / 34);
        const threshold =
          bayer[(((y / 6) | 0) % 4) * 4 + (((x / 6) | 0) % 4)] ?? 0;
        if (ring > threshold) {
          g.globalAlpha = (0.25 + ring * 0.6) * (1 - leave);
          g.fillStyle = "#9fb0ff";
        } else if (
          glow * (0.55 + 0.45 * Math.sin(t * 1.6 + d / 60)) >
          threshold + 0.25
        ) {
          g.globalAlpha = 0.22 * (1 - leave);
          g.fillStyle = "#5b74f0";
        } else continue;
        g.fillRect(x, y, 2, 2);
      }
    }
    g.globalAlpha = 1;
  }

  #cat(
    g: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    t: number,
    leave: number,
  ): void {
    const U = 14;
    const scale = 1 - leave * 0.84;
    const ox = cx + (34 - cx) * leave;
    const oy = cy + (74 - cy) * leave + Math.sin(t * 2.2) * 2 * (1 - leave);
    const blink = [2.2, 5.9, 9.6].some((b) => t > b && t < b + 0.14);
    const ear = t > 2.9 && t < 3.08;
    const glint = (t - 1.75) / 0.55;
    for (const cell of catCells) {
      const dx = (cell.x + 0.5 - 8) * U;
      const dy = (cell.y + 0.5 - 6) * U;
      let color = catColors[cell.c];
      if (blink && cell.y === 6 && (cell.c === "d" || cell.c === "w"))
        color = catColors.b;
      if (blink && cell.y === 7 && cell.c === "d") color = catColors.d;
      const band = glint - (cell.x + cell.y) / 26;
      const bright =
        band > 0 && band < 0.07 && (cell.c === "b" || cell.c === "l");
      const shown = clamp((t - 0.7 - (Math.hypot(dx, dy) / 150) * 0.6) / 0.5);
      const lift = ear && cell.x <= 4 && cell.y <= 2 ? -U : 0;
      const x = ox + (dx - U / 2) * scale;
      const y = oy + (dy - U / 2 + lift) * scale;
      const s = U * scale;
      g.fillStyle = bright ? "#dfe5ff" : color;
      if (shown >= 1) {
        g.fillRect(x, y, s + 0.5, s + 0.5);
        continue;
      }
      const q = s / 3;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          if (shown > (bayer[(j % 4) * 4 + ((i + cell.x) % 4)] ?? 1)) {
            g.fillRect(x + i * q, y + j * q, q, q);
          }
        }
      }
    }
  }

  #wordmark(
    g: CanvasRenderingContext2D,
    cx: number,
    y: number,
    progress: (letter: number) => number,
    alpha: number,
  ): void {
    if (!this.#wordImage || alpha <= 0) return;
    const x0 = cx - 210;
    const y0 = y - 45;
    g.globalAlpha = alpha;
    if (progress(6) >= 1) {
      g.drawImage(this.#wordImage, x0, y0);
    } else {
      g.fillStyle = "#ededef";
      for (const p of this.#word) {
        const q = progress(p.letter);
        if (q > p.t) g.fillRect(x0 + p.x, y0 + p.y - (1 - q) * 8, 3, 3);
      }
    }
    g.globalAlpha = 1;
  }

  #status(
    g: CanvasRenderingContext2D,
    cx: number,
    y: number,
    alpha: number,
  ): void {
    const now = this.#time(performance.now());
    if (this.#statusAt === undefined || alpha <= 0 || this.#lines.length === 0)
      return;
    const since = now - this.#statusAt;
    const ready = this.#readyAt !== undefined;
    // Without knowing how long loading takes, the bar slows down as it nears the end.
    const k = ready ? 1 : 0.92 * (1 - Math.exp(-since / 1.6));
    const index = Math.min(this.#lines.length - 1, Math.floor(since / 0.9));
    const line = ready ? this.#readyLabel : (this.#lines[index] ?? "");
    g.globalAlpha = alpha * ease(since / 0.3);
    g.font = '500 12.5px "Geist Mono", ui-monospace, monospace';
    g.textAlign = "center";
    g.fillStyle = "#85858e";
    g.fillText(line, cx, y);
    const width = 220;
    g.fillStyle = "#26262b";
    roundRect(g, cx - width / 2, y + 16, width, 4);
    g.fillStyle = ready ? "#4ade80" : "#7b93ff";
    roundRect(g, cx - width / 2, y + 16, width * Math.max(0.06, k), 4);
    g.textAlign = "start";
    g.globalAlpha = 1;
  }
}

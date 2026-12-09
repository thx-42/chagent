import i18next from "i18next";
import type { DeviceCodeShown, LauncherState } from "../launcher-api.ts";

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`launcher.html has no #${id}`);
  return element as T;
}

/** Fills every `data-t` element with its translation. */
export function translatePage(locale: string): void {
  document.documentElement.lang = locale;
  for (const element of document.querySelectorAll<HTMLElement>("[data-t]")) {
    element.textContent = i18next.t(element.dataset.t ?? "");
  }
}

/** Shows one screen (or none, to leave only the animation). */
export function show(screen: "address" | "code" | undefined): void {
  byId("address").hidden = screen !== "address";
  byId("code").hidden = screen !== "code";
  byId("scene").classList.toggle("gone", screen !== undefined);
}

/** The instances already used on this Mac, as buttons. */
export function showRecent(
  recent: LauncherState["recent"],
  choose: (item: LauncherState["recent"][number]) => void,
): void {
  byId("recent-block").hidden = recent.length === 0;
  const list = byId("recent");
  list.replaceChildren(
    ...recent.map((item) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "recent";
      const host = document.createElement("span");
      host.className = "host";
      host.textContent = item.local
        ? i18next.t("address.localName")
        : item.host;
      const state = document.createElement("span");
      state.className = "t3";
      state.textContent = i18next.t(
        item.signedIn ? "address.signedIn" : "address.signedOut",
      );
      button.append(host, state);
      button.addEventListener("click", () => choose(item));
      row.append(button);
      return row;
    }),
  );
}

/** The code in tiles, `K7QD-X4MR`, and its countdown. */
export function showCode(code: DeviceCodeShown): () => void {
  byId("code-hint").textContent = i18next.t("code.hint", { host: code.host });
  byId("code-error").textContent = "";
  const clean = code.userCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  byId("tiles").replaceChildren(
    ...[...clean].flatMap((letter, index) => {
      const tile = document.createElement("span");
      tile.textContent = letter;
      if (index !== 4) return [tile];
      const dash = document.createElement("span");
      dash.className = "dash";
      dash.textContent = "–";
      return [dash, tile];
    }),
  );
  const format = new Intl.DurationFormat(i18next.language, { style: "long" });
  const tick = () => {
    const left = Math.max(0, Math.round((code.expiresAt - Date.now()) / 1000));
    const time = format.format({
      minutes: Math.floor(left / 60),
      seconds: left % 60,
    });
    byId("expires").textContent = i18next.t("code.expires", { time });
  };
  tick();
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
}

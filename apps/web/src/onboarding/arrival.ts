const key = "chagent:arrival";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function markArrival(store: Store): void {
  store.setItem(key, "pending");
}

export function arrivalPending(store: Store): boolean {
  return store.getItem(key) === "pending";
}

export function dismissArrival(store: Store): void {
  store.removeItem(key);
}

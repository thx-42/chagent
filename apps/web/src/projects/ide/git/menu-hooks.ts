import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const margin = 8;
const gap = 6;
const tallest = 420;

/** Closes on Escape and on a click outside the element. */
export function useDismiss(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);
  return ref;
}

/**
 * Keeps a menu opened under its anchor (its positioned parent) inside the
 * window: shifted left when it would pass the right edge, and no taller than
 * the room left below.
 */
export function useInScreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const fit = () => {
      const menu = ref.current;
      const anchor = menu?.parentElement?.getBoundingClientRect();
      if (!menu || !anchor) return;
      const right = anchor.left + menu.offsetWidth;
      const shift = Math.max(
        margin - anchor.left,
        Math.min(0, window.innerWidth - margin - right),
      );
      const room = window.innerHeight - margin - anchor.bottom - gap;
      setStyle({
        translate: `${shift}px 0`,
        maxHeight: Math.min(tallest, room),
      });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return { ref, style };
}

const cells = Array.from({ length: 16 }, (_, index) => index);

/** The working state: a 4×4 grid of pixels lit in a wave (D-147). */
export function PixLoader() {
  return (
    <span className="pix flex-none" aria-hidden="true">
      {cells.map((cell) => (
        <i key={cell} />
      ))}
    </span>
  );
}

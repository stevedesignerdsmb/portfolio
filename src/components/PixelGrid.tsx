/** 3×3 pixel loader: cells light up in a snake, like beautifului.dev's "Drive". */
export function PixelGrid() {
  const order = [0, 1, 2, 5, 4, 3, 6, 7, 8];
  return (
    <span aria-hidden className="grid size-[11px] grid-cols-3 gap-px">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className="pixel size-[3px] rounded-[0.5px] bg-fg" style={{ animationDelay: `${order.indexOf(i) * 90}ms` }} />
      ))}
    </span>
  );
}

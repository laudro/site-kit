/**
 * Tab to focus after a key press: ArrowRight/ArrowLeft wrap around, Home and End jump to the
 * ends. Null for any other key (leave the event alone) or when there are no tabs.
 */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const wrap = (i: number) => (i + count) % count;
  if (key === "ArrowRight") return wrap(current + 1);
  if (key === "ArrowLeft") return wrap(current - 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

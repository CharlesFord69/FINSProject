export function formatSquareMeters(area: number): string {
  return (Number.isFinite(area) ? area : 0).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

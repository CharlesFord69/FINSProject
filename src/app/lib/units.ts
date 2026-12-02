export function formatSquareMeters(area: number): string {
  return Math.round(Number.isFinite(area) ? area : 0).toLocaleString();
}

/**
 * A4: Preselect ONLY an accepted application when there is exactly one accepted.
 * Never preselect preparing, refused, or withdrawn applications.
 */
export function pickDefaultApplicationId(apps: Array<{ id: string; status: string }>): string {
  const accepted = apps.filter((a) => a.status === "accepted");
  return accepted.length === 1 ? accepted[0].id : "";
}

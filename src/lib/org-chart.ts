/**
 * Groups the team directory into an org chart: the organization's admins at the top, then one
 * group per department with its lead first and everyone else in that department under them.
 * Pure (no DB) so the Team page and tests share it.
 */
export type OrgPerson = { id: string; name: string; role: "admin" | "leader" | "volunteer"; departmentId: string | null };
export type OrgDepartment = { id: string; name: string; leadId: string | null };

export type OrgTeam<P> = { department: OrgDepartment; lead: P | null; members: P[] };
export type OrgChart<P> = { top: P[]; teams: OrgTeam<P>[]; unassigned: P[] };

export function buildOrgChart<P extends OrgPerson>(people: P[], departments: OrgDepartment[]): OrgChart<P> {
  const byName = (a: P, b: P) => a.name.localeCompare(b.name);
  const placed = new Set<string>();

  const teams: OrgTeam<P>[] = departments.map((d) => {
    const lead = (d.leadId && people.find((p) => p.id === d.leadId)) || null;
    if (lead) placed.add(lead.id);
    return { department: d, lead, members: [] };
  });

  // Admins who don't lead a department sit at the top (e.g. the founder).
  const top = people.filter((p) => p.role === "admin" && !placed.has(p.id)).sort(byName);
  top.forEach((p) => placed.add(p.id));

  const teamById = new Map(teams.map((t) => [t.department.id, t]));
  const unassigned: P[] = [];
  for (const p of [...people].sort(byName)) {
    if (placed.has(p.id)) continue;
    const team = p.departmentId ? teamById.get(p.departmentId) : undefined;
    if (team) team.members.push(p);
    else unassigned.push(p);
  }

  return { top, teams: teams.filter((t) => t.lead || t.members.length), unassigned };
}

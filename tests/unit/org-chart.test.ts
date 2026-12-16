import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOrgChart, type OrgPerson } from "../../src/lib/org-chart";

const P = (id: string, name: string, role: OrgPerson["role"], departmentId: string | null): OrgPerson => ({ id, name, role, departmentId });
const people = [
  P("j", "Jacob", "admin", null),
  P("d", "David", "leader", "prog"),
  P("r", "Reese", "volunteer", "prog"),
  P("a", "Alan", "leader", "out"),
  P("s", "Shiv", "volunteer", "out"),
  P("ju", "Julia", "volunteer", "out"),
  P("n", "New Person", "volunteer", null),
];
const departments = [
  { id: "out", name: "Outreach", leadId: "a" },
  { id: "prog", name: "Programs", leadId: "d" },
  { id: "media", name: "Media", leadId: null },
];

test("admins sit at the top; each team shows its lead first and members under them", () => {
  const chart = buildOrgChart(people, departments);
  assert.deepEqual(chart.top.map((p) => p.id), ["j"]);
  const out = chart.teams.find((t) => t.department.id === "out")!;
  assert.equal(out.lead?.id, "a");
  assert.deepEqual(out.members.map((p) => p.name), ["Julia", "Shiv"]);
  assert.equal(chart.teams.find((t) => t.department.id === "prog")!.lead?.id, "d");
});

test("empty departments are hidden and people without a team are listed separately", () => {
  const chart = buildOrgChart(people, departments);
  assert.equal(chart.teams.some((t) => t.department.id === "media"), false);
  assert.deepEqual(chart.unassigned.map((p) => p.id), ["n"]);
});

test("a lead outside their own department still leads it and is not listed twice", () => {
  const chart = buildOrgChart([P("x", "Xena", "leader", null), P("y", "Yu", "volunteer", "t")], [{ id: "t", name: "T", leadId: "x" }]);
  assert.equal(chart.teams[0].lead?.id, "x");
  assert.equal(chart.unassigned.length, 0);
  assert.deepEqual(chart.teams[0].members.map((p) => p.id), ["y"]);
});

test("an admin who leads a department appears under that department, not at the top", () => {
  const chart = buildOrgChart([P("j", "Jacob", "admin", "m")], [{ id: "m", name: "Media", leadId: "j" }]);
  assert.equal(chart.top.length, 0);
  assert.equal(chart.teams[0].lead?.id, "j");
});

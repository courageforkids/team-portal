"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Crown, LayoutList, Network, Search, Users, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { ROLE_LABEL } from "@/lib/task-meta";
import { buildOrgChart } from "@/lib/org-chart";

export type DirectoryCard = {
  id: string; name: string; title: string; role: "admin" | "leader" | "volunteer"; avatarFileId: string | null; responsibilities: string;
  departmentId: string | null; departmentName: string | null; departmentColor: string | null;
};

export type DirectoryDepartment = { id: string; name: string; color: string; leadId: string | null };

export function TeamDirectory({ people, departments }: { people: DirectoryCard[]; departments: DirectoryDepartment[] }) {
  const [view, setView] = useState<"teams" | "everyone">("teams");
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return people.filter((p) =>
      (!dept || (dept === "none" ? !p.departmentId : p.departmentId === dept)) &&
      (!needle || [p.name, p.title, p.departmentName ?? "", p.responsibilities, ROLE_LABEL[p.role]].some((s) => s.toLowerCase().includes(needle))));
  }, [people, q, dept]);
  const hasUnassigned = people.some((p) => !p.departmentId);

  const toggle = (
    <div className="mb-5 inline-flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="How to show the team">
      {([["teams", "Teams", Network], ["everyone", "Everyone", LayoutList]] as const).map(([key, label, Icon]) => (
        <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
          className={`focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition ${view === key ? "bg-brand-soft text-brand-ink" : "text-muted hover:text-fg"}`}>
          <Icon className="h-4 w-4" aria-hidden />{label}
        </button>
      ))}
    </div>
  );

  if (view === "teams") return <>{toggle}<TeamsView people={people} departments={departments} /></>;

  return (
    <>
      {toggle}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor="team-q" className="sr-only">Search people</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
          <Input id="team-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, title or responsibility" className="pl-9" />
        </div>
        <div className="sm:w-60">
          <label htmlFor="team-dept" className="sr-only">Filter by department</label>
          <Select id="team-dept" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {hasUnassigned && <option value="none">No department</option>}
          </Select>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{shown.length} {shown.length === 1 ? "person" : "people"} shown</p>

      {shown.length === 0 ? (
        <div className="card">
          <EmptyState icon={Users} title="No one matches that search"
            action={<Button variant="secondary" onClick={() => { setQ(""); setDept(""); }}><X className="h-4 w-4" aria-hidden />Clear filters</Button>}>
            Try a first name, a title like &ldquo;Director&rdquo;, or another department.
          </EmptyState>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => (
            <li key={p.id}>
              <PersonCard p={p} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function PersonCard({ p, lead }: { p: DirectoryCard; lead?: boolean }) {
  return (
    <Link href={`/team/${p.id}`} className="focus-ring card group flex h-full flex-col p-5 transition hover:border-line-strong hover:shadow-card">
      <div className="flex items-start gap-3.5">
        <Avatar name={p.name} fileId={p.avatarFileId} size={48} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-fg group-hover:text-brand-ink">{p.name}</h3>
          <p className="truncate text-sm text-fg-2">{p.title || ROLE_LABEL[p.role]}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {lead && <Badge tone="accent" className="text-[11px]"><Crown className="h-3 w-3" aria-hidden />Leads the team</Badge>}
            {!lead && p.departmentName && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: p.departmentColor ?? "var(--faint)" }} aria-hidden />{p.departmentName}
              </span>
            )}
            <Badge tone={p.role === "admin" ? "brand" : p.role === "leader" ? "violet" : "neutral"} className="text-[11px]">{ROLE_LABEL[p.role]}</Badge>
          </div>
        </div>
      </div>
      {p.responsibilities && <p className="mt-3.5 line-clamp-2 border-t border-line pt-3 text-sm text-muted">{p.responsibilities}</p>}
    </Link>
  );
}

function TeamsView({ people, departments }: { people: DirectoryCard[]; departments: DirectoryDepartment[] }) {
  const chart = useMemo(() => buildOrgChart(people, departments), [people, departments]);
  if (!chart.top.length && !chart.teams.length && !chart.unassigned.length) {
    return <div className="card"><EmptyState icon={Users} title="No one here yet">Team members show up here once they join.</EmptyState></div>;
  }
  return (
    <div className="space-y-8">
      {chart.top.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Leadership">
          {chart.top.map((p) => <li key={p.id}><PersonCard p={p} /></li>)}
        </ul>
      )}
      {chart.teams.map(({ department: d, lead, members }) => {
        const color = departments.find((x) => x.id === d.id)?.color;
        const n = (lead ? 1 : 0) + members.length;
        return (
          <section key={d.id} aria-labelledby={`team-${d.id}`}>
            <h2 id={`team-${d.id}`} className="mb-3 flex items-center gap-2 text-base font-semibold text-fg">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color ?? "var(--faint)" }} aria-hidden />
              {d.name}
              <span className="text-sm font-normal text-muted">· {n} {n === 1 ? "person" : "people"}</span>
            </h2>
            {lead ? (
              <div className="max-w-md"><PersonCard p={lead} lead /></div>
            ) : (
              <p className="text-sm text-muted">No lead set for this team yet.</p>
            )}
            {members.length > 0 && (
              <div className="mt-3 border-l-2 pl-4 sm:ml-6 sm:pl-6" style={{ borderColor: color ?? "var(--line)" }}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{lead ? `Under ${lead.name.split(" ")[0]}` : "Members"}</p>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {members.map((p) => <li key={p.id}><PersonCard p={p} /></li>)}
                </ul>
              </div>
            )}
          </section>
        );
      })}
      {chart.unassigned.length > 0 && (
        <section aria-labelledby="team-none">
          <h2 id="team-none" className="mb-3 text-base font-semibold text-fg">Not on a team yet</h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {chart.unassigned.map((p) => <li key={p.id}><PersonCard p={p} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

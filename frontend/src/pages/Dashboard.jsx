import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import { api } from "../lib/api";
import { ArrowUpRight, FileText, ListChecks, Rocket, Zap } from "lucide-react";

function StatCard({ label, value, helper, testid }) {
  return (
    <div data-testid={testid} className="bg-white border border-slate-200 p-5">
      <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="font-display text-4xl font-black tracking-tighter mt-2 text-slate-900">{value}</div>
      {helper && <div className="text-xs text-slate-500 mt-1">{helper}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/dashboard/summary").then(r => setData(r.data)).catch(() => setData(null));
  }, []);

  if (!data) {
    return (
      <Layout title="Overview" subtitle="Dashboard">
        <div className="text-slate-500">Loading…</div>
      </Layout>
    );
  }

  const { counts, active_sprints, recent_stories } = data;
  const total = counts.todo + counts.in_progress + counts.done;
  const donePct = total ? Math.round((counts.done / total) * 100) : 0;

  return (
    <Layout
      title="Overview"
      subtitle="Dashboard"
      actions={
        <Link
          to="/chat"
          data-testid="ask-assistant-cta"
          className="inline-flex items-center gap-2 bg-[#0033FF] hover:bg-[#0024B3] text-white px-4 py-2 text-sm font-semibold transition-colors"
        >
          <Zap className="w-4 h-4" /> Ask the Assistant
        </Link>
      }
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard testid="stat-documents" label="Documents" value={counts.documents} helper="Requirement files uploaded" />
        <StatCard testid="stat-epics" label="Epics" value={counts.epics} helper="Grouped deliverables" />
        <StatCard testid="stat-stories" label="User Stories" value={counts.stories} helper={`${counts.backlog} in backlog`} />
        <StatCard testid="stat-sprints" label="Sprints" value={counts.sprints} helper={`${active_sprints.length} active`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
        {/* Status breakdown */}
        <div className="lg:col-span-1 bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-xl font-bold">Story Status</h3>
            <Badge kind="status" value="Done">{donePct}% DONE</Badge>
          </div>
          <div className="space-y-3">
            {[
              { k: "To Do", v: counts.todo, c: "#64748B" },
              { k: "In Progress", v: counts.in_progress, c: "#0033FF" },
              { k: "Done", v: counts.done, c: "#10B981" },
            ].map(row => {
              const pct = total ? (row.v / total) * 100 : 0;
              return (
                <div key={row.k}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono font-semibold text-slate-700">{row.k}</span>
                    <span className="font-mono text-slate-500">{row.v}</span>
                  </div>
                  <div className="h-1 bg-slate-100">
                    <div style={{ width: `${pct}%`, background: row.c }} className="h-1 transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Active sprints */}
        <div className="lg:col-span-2 bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-xl font-bold">Active Sprints</h3>
            <Link to="/sprints" className="text-xs text-[#0033FF] font-semibold inline-flex items-center gap-1 hover:underline">
              View all <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          {active_sprints.length === 0 ? (
            <div className="text-sm text-slate-500">No active sprints.</div>
          ) : (
            <div className="space-y-3">
              {active_sprints.map(s => (
                <Link
                  key={s.id}
                  to={`/sprints/${s.id}`}
                  data-testid={`active-sprint-${s.id}`}
                  className="block border border-slate-200 p-4 hover:border-slate-400 transition-colors"
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-display font-bold text-lg text-slate-900">{s.name}</div>
                    <Badge kind="status" value="In Progress">ACTIVE</Badge>
                  </div>
                  <div className="text-sm text-slate-600">{s.goal}</div>
                  <div className="mt-2 text-xs text-slate-500 font-mono">
                    {s.start_date.slice(0, 10)} → {s.end_date.slice(0, 10)} · Capacity {s.capacity_points} pts
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent stories */}
      <div className="bg-white border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-xl font-bold">Recent Stories</h3>
          <Link to="/backlog" className="text-xs text-[#0033FF] font-semibold inline-flex items-center gap-1 hover:underline">
            Open backlog <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="divide-y divide-slate-200">
          {recent_stories.map(s => (
            <div key={s.id} className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">{s.title}</div>
                <div className="text-xs text-slate-500 font-mono truncate">
                  As a <span className="text-slate-700">{s.role}</span> — {s.goal}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <Badge kind="priority" value={s.priority} />
                <Badge kind="status" value={s.status} />
                <span className="text-xs font-mono text-slate-500 w-8 text-right">{s.story_points}pts</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
        {[
          { to: "/documents", icon: FileText, t: "Upload requirements", d: "Drop a PDF or DOCX — get a backlog in seconds." },
          { to: "/backlog", icon: ListChecks, t: "Refine the backlog", d: "Filter, prioritize and export stories." },
          { to: "/sprints", icon: Rocket, t: "Plan a sprint", d: "Assign stories, set goals, track burndown." },
        ].map((card, idx) => (
          <Link
            key={idx}
            to={card.to}
            className="group bg-white border border-slate-200 p-5 hover:border-slate-900 transition-colors"
          >
            <card.icon className="w-5 h-5 text-[#0033FF] mb-3" strokeWidth={1.75} />
            <div className="font-display font-bold text-lg text-slate-900">{card.t}</div>
            <div className="text-sm text-slate-600 mt-1">{card.d}</div>
            <div className="mt-3 text-xs text-[#0033FF] font-semibold inline-flex items-center gap-1">
              Open <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        ))}
      </div>
    </Layout>
  );
}

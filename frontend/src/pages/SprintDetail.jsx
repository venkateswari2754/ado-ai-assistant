import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import StoryDrawer from "../components/StoryDrawer";
import { api } from "../lib/api";
import { ArrowLeft, AlertTriangle } from "lucide-react";

export default function SprintDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [epics, setEpics] = useState([]);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    const [r, e] = await Promise.all([api.get(`/sprints/${id}`), api.get("/epics")]);
    setData(r.data);
    setEpics(e.data);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const updateStory = async (patch) => {
    if (!selected) return;
    const r = await api.patch(`/stories/${selected.id}`, patch);
    setSelected(r.data);
    await load();
  };

  if (!data) {
    return (
      <Layout title="Sprint" subtitle="Loading…">
        <div className="text-slate-500">Loading…</div>
      </Layout>
    );
  }

  const { sprint, stories, metrics, blockers } = data;
  const { total_points, done_points, in_progress_points, todo_points, completion_pct } = metrics;

  const byStatus = {
    "To Do": stories.filter((s) => s.status === "To Do"),
    "In Progress": stories.filter((s) => s.status === "In Progress"),
    "Done": stories.filter((s) => s.status === "Done"),
  };

  return (
    <Layout
      title={sprint.name}
      subtitle="Sprint"
      actions={
        <Link
          to="/sprints"
          data-testid="back-to-sprints"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" /> All sprints
        </Link>
      }
    >
      <div className="bg-white border border-slate-200 p-6 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-1">Sprint Goal</div>
            <div className="font-display text-xl font-bold text-slate-900">{sprint.goal}</div>
            <div className="text-xs font-mono text-slate-500 mt-2">
              {sprint.start_date.slice(0, 10)} → {sprint.end_date.slice(0, 10)} · Capacity {sprint.capacity_points} pts · Status {sprint.status}
            </div>
          </div>
          <Badge kind="status" value={sprint.status === "Active" ? "In Progress" : sprint.status === "Completed" ? "Done" : "To Do"}>
            {sprint.status.toUpperCase()}
          </Badge>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { l: "Total Points", v: total_points },
          { l: "Done", v: done_points, c: "#10B981" },
          { l: "In Progress", v: in_progress_points, c: "#0033FF" },
          { l: "To Do", v: todo_points, c: "#64748B" },
        ].map((m) => (
          <div key={m.l} className="bg-white border border-slate-200 p-4">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{m.l}</div>
            <div className="font-display text-3xl font-black tracking-tighter mt-1">{m.v}</div>
          </div>
        ))}
      </div>

      {/* Burndown-lite progress */}
      <div className="bg-white border border-slate-200 p-6 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-lg font-bold">Burndown Progress</h3>
          <span className="text-xs font-mono text-slate-500">{completion_pct}% complete</span>
        </div>
        <div className="h-3 bg-slate-100 flex overflow-hidden">
          <div style={{ width: `${total_points ? (done_points / total_points) * 100 : 0}%` }} className="bg-emerald-500" />
          <div style={{ width: `${total_points ? (in_progress_points / total_points) * 100 : 0}%` }} className="bg-[#0033FF]" />
          <div style={{ width: `${total_points ? (todo_points / total_points) * 100 : 0}%` }} className="bg-slate-300" />
        </div>
        <div className="flex gap-4 mt-3 text-xs font-mono text-slate-600">
          <span><span className="inline-block w-3 h-3 bg-emerald-500 mr-1 align-middle"></span>Done {done_points}</span>
          <span><span className="inline-block w-3 h-3 bg-[#0033FF] mr-1 align-middle"></span>In Progress {in_progress_points}</span>
          <span><span className="inline-block w-3 h-3 bg-slate-300 mr-1 align-middle"></span>To Do {todo_points}</span>
        </div>
      </div>

      {/* Blockers */}
      {blockers.length > 0 && (
        <div className="bg-red-50 border border-red-200 p-4 mb-6">
          <div className="flex items-center gap-2 text-red-800 font-semibold mb-2">
            <AlertTriangle className="w-4 h-4" /> {blockers.length} blocker{blockers.length === 1 ? "" : "s"}
          </div>
          <ul className="list-disc list-inside text-sm text-red-900 space-y-1">
            {blockers.map((b) => (
              <li key={b.id}><strong>{b.title}</strong> — {b.blocker}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Kanban */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {Object.entries(byStatus).map(([status, items]) => (
          <div key={status} className="bg-white border border-slate-200">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="font-display font-bold text-slate-900">{status}</div>
              <span className="text-xs font-mono text-slate-500">{items.length}</span>
            </div>
            <div className="p-2 space-y-2 min-h-[200px]">
              {items.map((s) => (
                <button
                  key={s.id}
                  data-testid={`sprint-story-${s.id}`}
                  onClick={() => setSelected(s)}
                  className="w-full text-left border border-slate-200 p-3 hover:border-slate-400 transition-colors"
                >
                  <div className="font-semibold text-sm text-slate-900">{s.title}</div>
                  <div className="flex items-center gap-1 mt-2 flex-wrap">
                    <Badge kind="priority" value={s.priority} />
                    <span className="text-xs font-mono text-slate-500 ml-auto">{s.story_points}pts</span>
                  </div>
                </button>
              ))}
              {items.length === 0 && (
                <div className="text-xs text-slate-400 text-center py-6 font-mono">Empty</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <StoryDrawer
          story={selected}
          epics={epics}
          onClose={() => setSelected(null)}
          onUpdate={updateStory}
        />
      )}
    </Layout>
  );
}

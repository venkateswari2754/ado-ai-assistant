import React, { useEffect, useMemo, useState } from "react";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import StoryDrawer from "../components/StoryDrawer";
import { api, API } from "../lib/api";
import { Download, Filter } from "lucide-react";

const PRIORITIES = ["High", "Medium", "Low"];
const STATUSES = ["To Do", "In Progress", "Done"];
const TAGS = ["Backend", "Frontend", "API", "AI", "Database", "UX", "Security", "Infrastructure"];

export default function Backlog() {
  const [stories, setStories] = useState([]);
  const [epics, setEpics] = useState([]);
  const [filters, setFilters] = useState({ priority: "", status: "", tag: "", epic_id: "" });
  const [selected, setSelected] = useState(null);

  const load = async () => {
    const params = {};
    Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
    const [s, e] = await Promise.all([api.get("/stories", { params }), api.get("/epics")]);
    setStories(s.data);
    setEpics(e.data);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const grouped = useMemo(() => {
    const epicMap = Object.fromEntries(epics.map((e) => [e.id, e]));
    const groups = {};
    for (const st of stories) {
      const key = st.epic_id || "_none";
      if (!groups[key]) groups[key] = { epic: epicMap[st.epic_id] || null, items: [] };
      groups[key].items.push(st);
    }
    return Object.values(groups);
  }, [stories, epics]);

  const updateStory = async (patch) => {
    if (!selected) return;
    const r = await api.patch(`/stories/${selected.id}`, patch);
    setSelected(r.data);
    await load();
  };

  const exportFile = (fmt) => {
    window.open(`${API}/stories/export/${fmt}`, "_blank");
  };

  return (
    <Layout
      title="Backlog"
      subtitle="Stories"
      actions={
        <div className="flex gap-2">
          <button
            data-testid="export-json"
            onClick={() => exportFile("json")}
            className="inline-flex items-center gap-2 bg-white border border-slate-200 hover:border-slate-400 px-3 py-2 text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" /> JSON
          </button>
          <button
            data-testid="export-csv"
            onClick={() => exportFile("csv")}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white px-3 py-2 text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" /> CSV
          </button>
        </div>
      }
    >
      {/* Filters */}
      <div className="bg-white border border-slate-200 p-4 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-slate-500" />
          <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Filters</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <select
            data-testid="filter-priority"
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0033FF]"
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select
            data-testid="filter-status"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0033FF]"
          >
            <option value="">All statuses</option>
            {STATUSES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select
            data-testid="filter-tag"
            value={filters.tag}
            onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0033FF]"
          >
            <option value="">All tags</option>
            {TAGS.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select
            data-testid="filter-epic"
            value={filters.epic_id}
            onChange={(e) => setFilters({ ...filters, epic_id: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#0033FF]"
          >
            <option value="">All epics</option>
            {epics.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
      </div>

      {grouped.length === 0 && (
        <div className="bg-white border border-slate-200 p-12 text-center">
          <div className="font-display text-xl font-bold text-slate-900">No stories match the filters</div>
          <div className="text-sm text-slate-500 mt-1">Upload a document or loosen the filters.</div>
        </div>
      )}

      <div className="space-y-6">
        {grouped.map((g, gi) => (
          <section key={gi}>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="font-display text-xl font-bold text-slate-900">
                {g.epic ? g.epic.title : "No Epic"}
              </h3>
              <span className="text-xs font-mono text-slate-500">{g.items.length} stories</span>
            </div>
            {g.epic?.description && (
              <p className="text-sm text-slate-600 mb-3">{g.epic.description}</p>
            )}
            <div className="bg-white border border-slate-200 divide-y divide-slate-200">
              {g.items.map((s) => (
                <button
                  key={s.id}
                  data-testid={`story-row-${s.id}`}
                  onClick={() => setSelected(s)}
                  className="w-full text-left px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{s.title}</div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                      As a {s.role} — {s.goal}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
                    {(s.tags || []).slice(0, 3).map((t) => <Badge key={t} value={t} />)}
                    <Badge kind="priority" value={s.priority} />
                    <Badge kind="status" value={s.status} />
                    <span className="text-xs font-mono text-slate-700 w-12 text-right">{s.story_points}pts</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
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

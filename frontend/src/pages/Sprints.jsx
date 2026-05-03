import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import { api } from "../lib/api";
import { ArrowUpRight, Calendar } from "lucide-react";

export default function Sprints() {
  const [sprints, setSprints] = useState([]);

  useEffect(() => {
    api.get("/sprints").then((r) => setSprints(r.data));
  }, []);

  return (
    <Layout title="Sprints" subtitle="Planning">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sprints.map((s) => (
          <Link
            key={s.id}
            to={`/sprints/${s.id}`}
            data-testid={`sprint-card-${s.id}`}
            className="bg-white border border-slate-200 p-5 hover:border-slate-900 transition-colors block"
          >
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-1">Sprint</div>
                <h3 className="font-display text-xl font-bold text-slate-900">{s.name}</h3>
              </div>
              <Badge
                kind="status"
                value={s.status === "Active" ? "In Progress" : s.status === "Completed" ? "Done" : "To Do"}
              >
                {s.status.toUpperCase()}
              </Badge>
            </div>
            <p className="text-sm text-slate-700">{s.goal}</p>
            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between text-xs font-mono text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {s.start_date.slice(0, 10)} → {s.end_date.slice(0, 10)}
              </span>
              <span>{s.capacity_points} pts</span>
            </div>
            <div className="mt-3 text-xs text-[#0033FF] font-semibold inline-flex items-center gap-1">
              Open sprint <ArrowUpRight className="w-3 h-3" />
            </div>
          </Link>
        ))}
      </div>
      {sprints.length === 0 && (
        <div className="bg-white border border-slate-200 p-12 text-center">
          <div className="font-display text-xl font-bold text-slate-900">No sprints yet</div>
          <div className="text-sm text-slate-500 mt-1">Sprints appear here once scheduled.</div>
        </div>
      )}
    </Layout>
  );
}

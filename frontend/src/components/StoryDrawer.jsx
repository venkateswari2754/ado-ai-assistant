import React from "react";
import Badge from "./Badge";
import { X } from "lucide-react";

export default function StoryDrawer({ story, epics, onClose, onUpdate }) {
  if (!story) return null;
  const epic = epics.find((e) => e.id === story.epic_id);

  const setStatus = (status) => onUpdate({ status });
  const setPriority = (priority) => onUpdate({ priority });

  return (
    <div className="fixed inset-0 z-50 flex" data-testid="story-drawer">
      <div
        className="flex-1 bg-slate-900/40 backdrop-blur-sm"
        onClick={onClose}
        data-testid="drawer-backdrop"
      />
      <aside className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">User Story</div>
          <button
            data-testid="close-drawer"
            onClick={onClose}
            className="p-1 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-6">
          <h2 className="font-display text-3xl font-black tracking-tight">{story.title}</h2>

          <div className="flex flex-wrap gap-2 mt-4">
            <Badge kind="priority" value={story.priority} />
            <Badge kind="status" value={story.status} />
            <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider font-mono bg-slate-900 text-white">
              {story.story_points} PTS
            </span>
            {(story.tags || []).map((t) => (
              <Badge key={t} value={t} />
            ))}
          </div>

          {epic && (
            <div className="mt-6">
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-1">Epic</div>
              <div className="font-semibold text-slate-900">{epic.title}</div>
            </div>
          )}

          <div className="mt-6 bg-slate-50 border border-slate-200 p-4">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-2">Description</div>
            <div className="font-mono text-sm text-slate-800 leading-relaxed">
              <div><span className="text-slate-500">As a</span> <strong>{story.role}</strong>,</div>
              <div><span className="text-slate-500">I want to</span> {story.goal},</div>
              <div><span className="text-slate-500">so that</span> {story.benefit}.</div>
            </div>
          </div>

          <div className="mt-6">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-2">Acceptance Criteria</div>
            <div className="space-y-3">
              {(story.acceptance_criteria || []).map((a, i) => (
                <div key={i} data-testid={`ac-${i}`} className="border-l-2 border-[#0033FF] pl-3 py-1 font-mono text-sm">
                  <div><span className="text-slate-500">GIVEN</span> {a.given}</div>
                  <div><span className="text-slate-500">WHEN</span> {a.when}</div>
                  <div><span className="text-slate-500">THEN</span> {a.then}</div>
                </div>
              ))}
              {(!story.acceptance_criteria || story.acceptance_criteria.length === 0) && (
                <div className="text-sm text-slate-500">No acceptance criteria.</div>
              )}
            </div>
          </div>

          {story.blocker && (
            <div className="mt-6 bg-red-50 border border-red-200 p-4">
              <div className="text-[10px] uppercase tracking-[0.2em] text-red-700 mb-1">Blocker</div>
              <div className="text-sm text-red-900">{story.blocker}</div>
            </div>
          )}

          <div className="mt-8 grid grid-cols-2 gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-2">Update Status</div>
              <div className="flex gap-1">
                {["To Do", "In Progress", "Done"].map((s) => (
                  <button
                    key={s}
                    data-testid={`set-status-${s}`}
                    onClick={() => setStatus(s)}
                    className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      story.status === s
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-2">Priority</div>
              <div className="flex gap-1">
                {["High", "Medium", "Low"].map((p) => (
                  <button
                    key={p}
                    data-testid={`set-priority-${p}`}
                    onClick={() => setPriority(p)}
                    className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      story.priority === p
                        ? "bg-[#0033FF] text-white border-[#0033FF]"
                        : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

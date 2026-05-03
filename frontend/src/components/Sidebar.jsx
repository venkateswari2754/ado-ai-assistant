import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, FileText, ListChecks, Rocket, MessageSquare, Sparkles } from "lucide-react";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, testid: "nav-dashboard" },
  { to: "/documents", label: "Documents", icon: FileText, testid: "nav-documents" },
  { to: "/backlog", label: "Backlog", icon: ListChecks, testid: "nav-backlog" },
  { to: "/sprints", label: "Sprints", icon: Rocket, testid: "nav-sprints" },
  { to: "/chat", label: "Assistant", icon: MessageSquare, testid: "nav-chat" },
];

export default function Sidebar() {
  return (
    <aside
      className="hidden md:flex flex-col w-64 shrink-0 border-r border-slate-200 bg-white h-screen sticky top-0"
      data-testid="sidebar"
    >
      <div className="flex items-center gap-2 px-6 py-5 border-b border-slate-200">
        <div className="w-8 h-8 bg-[#0033FF] flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-white" strokeWidth={2} />
        </div>
        <div>
          <div className="font-display text-lg font-black tracking-tight leading-none">ADO.AI</div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mt-1">Project Assistant</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV.map(({ to, label, icon: Icon, end, testid }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            data-testid={testid}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 text-sm transition-colors duration-150 border-l-2 ${
                isActive
                  ? "bg-slate-50 border-[#0033FF] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`
            }
          >
            <Icon className="w-4 h-4" strokeWidth={1.75} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200">
        <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-1">Status</div>
        <div className="flex items-center gap-2 text-xs">
          <span className="w-2 h-2 bg-emerald-500 inline-block"></span>
          <span className="text-slate-700">GPT-5.2 · Connected</span>
        </div>
      </div>
    </aside>
  );
}

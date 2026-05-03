import React from "react";
import Sidebar from "./Sidebar";

export default function Layout({ children, title, subtitle, actions }) {
  return (
    <div className="min-h-screen flex bg-[#F8F9FA]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
          <div className="px-6 md:px-10 py-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{subtitle || "Workspace"}</div>
              <h1 data-testid="page-title" className="font-display text-2xl md:text-3xl font-black tracking-tight truncate">{title}</h1>
            </div>
            <div className="flex items-center gap-2">{actions}</div>
          </div>
        </header>
        <main className="flex-1 px-6 md:px-10 py-8">
          <div className="fade-up">{children}</div>
        </main>
      </div>
    </div>
  );
}

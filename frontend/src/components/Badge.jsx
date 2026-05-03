import React from "react";

const PRIORITY = {
  High: { bg: "#FEE2E2", text: "#991B1B", border: "#FECACA" },
  Medium: { bg: "#FEF3C7", text: "#92400E", border: "#FDE68A" },
  Low: { bg: "#E0E7FF", text: "#3730A3", border: "#C7D2FE" },
};

const STATUS = {
  "To Do": { bg: "#F1F5F9", text: "#475569", border: "#CBD5E1" },
  "In Progress": { bg: "#DBEAFE", text: "#1E3A8A", border: "#BFDBFE" },
  Done: { bg: "#D1FAE5", text: "#065F46", border: "#A7F3D0" },
};

const TAG = {
  Backend: { bg: "#FCE7F3", text: "#9D174D", border: "#FBCFE8" },
  Frontend: { bg: "#FEF3C7", text: "#92400E", border: "#FDE68A" },
  API: { bg: "#E0E7FF", text: "#3730A3", border: "#C7D2FE" },
  AI: { bg: "#F3E8FF", text: "#6B21A8", border: "#E9D5FF" },
  Database: { bg: "#DCFCE7", text: "#166534", border: "#BBF7D0" },
  UX: { bg: "#FFE4E6", text: "#9F1239", border: "#FECDD3" },
  Security: { bg: "#FEE2E2", text: "#991B1B", border: "#FECACA" },
  Infrastructure: { bg: "#F1F5F9", text: "#334155", border: "#CBD5E1" },
};

export default function Badge({ kind, value, children }) {
  const map = kind === "priority" ? PRIORITY : kind === "status" ? STATUS : TAG;
  const style = map[value] || { bg: "#F1F5F9", text: "#334155", border: "#CBD5E1" };
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider font-mono"
      style={{ background: style.bg, color: style.text, border: `1px solid ${style.border}` }}
    >
      {children || value}
    </span>
  );
}

import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Documents from "./pages/Documents";
import Backlog from "./pages/Backlog";
import Sprints from "./pages/Sprints";
import SprintDetail from "./pages/SprintDetail";
import Chat from "./pages/Chat";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/backlog" element={<Backlog />} />
        <Route path="/sprints" element={<Sprints />} />
        <Route path="/sprints/:id" element={<SprintDetail />} />
        <Route path="/chat" element={<Chat />} />
      </Routes>
    </BrowserRouter>
  );
}

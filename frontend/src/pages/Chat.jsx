import React, { useEffect, useRef, useState } from "react";
import Layout from "../components/Layout";
import { api } from "../lib/api";
import { mdToHtml } from "../lib/markdown";
import { Send, Loader2, Sparkles } from "lucide-react";

const SUGGESTIONS = [
  "Summarize the active sprint and list blockers",
  "List all High-priority stories not yet in a sprint",
  "Which stories depend on the AI-generation story?",
  "Suggest stories for the next sprint based on capacity",
];

export default function Chat() {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: msg, id: `u-${Date.now()}` }]);
    setSending(true);
    try {
      const r = await api.post("/chat", { session_id: sessionId, message: msg });
      if (!sessionId) setSessionId(r.data.session_id);
      setMessages((m) => [...m, r.data.assistant_message]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: "**Error.** " + (err?.response?.data?.detail || err.message), id: `e-${Date.now()}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <Layout title="Project Assistant" subtitle="Chat">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6" style={{ height: "calc(100vh - 180px)" }}>
        {/* Suggestions sidebar */}
        <div className="hidden lg:block bg-white border border-slate-200 p-4 overflow-y-auto">
          <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-3">Try asking</div>
          <div className="space-y-2">
            {SUGGESTIONS.map((q, i) => (
              <button
                key={i}
                data-testid={`suggestion-${i}`}
                onClick={() => send(q)}
                className="w-full text-left text-sm text-slate-700 border border-slate-200 p-3 hover:bg-slate-50 hover:border-slate-400 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
          <div className="mt-6 text-xs text-slate-500 leading-relaxed">
            The assistant answers <strong>only</strong> from uploaded documents, generated stories, and sprint data.
            Missing context? It will say so.
          </div>
        </div>

        {/* Chat column */}
        <div className="lg:col-span-3 bg-white border border-slate-200 flex flex-col min-h-0">
          <div ref={listRef} className="flex-1 overflow-y-auto p-6 space-y-4" data-testid="chat-messages">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500">
                <Sparkles className="w-8 h-8 text-[#0033FF] mb-3" />
                <div className="font-display text-xl font-bold text-slate-900">Ask anything about your project</div>
                <div className="text-sm mt-1 max-w-md">
                  Sprints, stories, requirements — grounded in your data with GPT-5.2.
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} data-testid={`msg-${m.role}`} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] px-4 py-3 border text-sm ${
                    m.role === "user"
                      ? "bg-[#0033FF] text-white border-[#0033FF]"
                      : "bg-slate-50 text-slate-900 border-slate-200 md-content"
                  }`}
                >
                  {m.role === "user" ? (
                    <div className="whitespace-pre-wrap">{m.content}</div>
                  ) : (
                    <div dangerouslySetInnerHTML={{ __html: mdToHtml(m.content) }} />
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="px-4 py-3 border border-slate-200 bg-slate-50 text-sm text-slate-500 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Thinking…
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-slate-200 p-4">
            <div className="flex gap-2 items-end">
              <textarea
                data-testid="chat-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ask about your sprint, stories, or requirements…"
                className="flex-1 border border-slate-200 p-3 text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-[#0033FF]"
              />
              <button
                data-testid="chat-send"
                onClick={() => send()}
                disabled={sending || !input.trim()}
                className="bg-[#0033FF] hover:bg-[#0024B3] disabled:opacity-50 text-white px-4 py-3 inline-flex items-center gap-2 text-sm font-semibold"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Send
              </button>
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400 mt-2">
              Enter to send · Shift+Enter for newline
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

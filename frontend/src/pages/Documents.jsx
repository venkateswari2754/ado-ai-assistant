import React, { useEffect, useRef, useState } from "react";
import Layout from "../components/Layout";
import { api, uploadDocument } from "../lib/api";
import { Upload, FileText, Trash2, Sparkles, CheckCircle2, Loader2 } from "lucide-react";

export default function Documents() {
  const [docs, setDocs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [generating, setGenerating] = useState(null);
  const fileRef = useRef(null);

  const refresh = async () => {
    const r = await api.get("/documents");
    setDocs(r.data);
  };

  useEffect(() => {
    refresh();
  }, []);

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    setStatus(null);
    try {
      await uploadDocument(f);
      setStatus({ type: "ok", msg: `Uploaded ${f.name}` });
      await refresh();
    } catch (err) {
      setStatus({ type: "err", msg: err?.response?.data?.detail || "Upload failed" });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const del = async (id) => {
    await api.delete(`/documents/${id}`);
    await refresh();
  };

  const generate = async (id) => {
    setGenerating(id);
    setStatus(null);
    try {
      const r = await api.post(`/documents/${id}/generate-stories`);
      setStatus({
        type: "ok",
        msg: `Created ${r.data.epics_created} epic(s) and ${r.data.stories_created} user stor${r.data.stories_created === 1 ? "y" : "ies"}.`,
      });
      await refresh();
    } catch (err) {
      setStatus({ type: "err", msg: err?.response?.data?.detail || "Generation failed" });
    } finally {
      setGenerating(null);
    }
  };

  return (
    <Layout
      title="Requirement Documents"
      subtitle="Intake"
      actions={
        <button
          data-testid="upload-btn"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center gap-2 bg-[#0033FF] hover:bg-[#0024B3] text-white px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Upload PDF / DOCX
        </button>
      }
    >
      <input
        ref={fileRef}
        data-testid="file-input"
        type="file"
        accept=".pdf,.docx,.txt,.md"
        className="hidden"
        onChange={onFile}
      />

      {status && (
        <div
          data-testid="upload-status"
          className={`mb-6 px-4 py-3 text-sm border ${
            status.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          {status.msg}
        </div>
      )}

      {docs.length === 0 ? (
        <div className="bg-white border border-slate-200 border-dashed p-12 text-center">
          <FileText className="w-10 h-10 mx-auto text-slate-300" strokeWidth={1.5} />
          <div className="font-display text-xl font-bold mt-4 text-slate-900">No documents yet</div>
          <div className="text-sm text-slate-500 mt-1">
            Upload a requirement document to auto-generate epics and user stories.
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white px-4 py-2 text-sm font-semibold"
          >
            <Upload className="w-4 h-4" /> Upload your first document
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-left text-[10px] uppercase tracking-[0.2em] text-slate-500">
                <th className="px-4 py-3">Filename</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {docs.map((d) => (
                <tr key={d.id} data-testid={`doc-row-${d.id}`} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{d.filename}</div>
                    <div className="text-xs text-slate-500 line-clamp-1 font-mono">{d.content_preview}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">{(d.size / 1024).toFixed(1)} KB</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{d.uploaded_at.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    {d.processed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {d.story_count} stories
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-slate-500">Pending</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        data-testid={`generate-${d.id}`}
                        disabled={generating === d.id}
                        onClick={() => generate(d.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0033FF] text-white hover:bg-[#0024B3] disabled:opacity-60"
                      >
                        {generating === d.id ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" /> Generating…
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" /> {d.processed ? "Regenerate" : "Generate Stories"}
                          </>
                        )}
                      </button>
                      <button
                        data-testid={`delete-${d.id}`}
                        onClick={() => del(d.id)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 border border-slate-200 hover:bg-slate-100"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 text-xs text-slate-500 font-mono">
        Supported: PDF, DOCX, TXT, MD · AI-powered extraction by GPT-5.2
      </div>
    </Layout>
  );
}

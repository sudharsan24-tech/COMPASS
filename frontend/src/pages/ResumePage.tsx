import { useState } from "react";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, formatDate, useApiGet } from "../components/ui";
import type { ResumePayload } from "../types";

interface ImportPreview {
  detected_skills: { slug: string; name: string; confidence: number; method: string }[];
  detected_email: string | null;
  line_count: number;
  preview: string[];
  note: string;
  extraction: { pages: number; method: string; warnings: string[] };
}

export default function ResumePage() {
  const { data, error, loading, reload } = useApiGet<ResumePayload>("/resume/me");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);

  async function decide(id: number, action: "approve" | "reject", text?: string) {
    setBusy(true);
    setActionError(null);
    try {
      await api.post(`/resume/me/suggestions/${id}`, { action, edited_text: text ?? null });
      setEditing(null);
      reload();
    } catch (cause) {
      setActionError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function saveSummary() {
    if (!data || summary === null) return;
    setBusy(true);
    try {
      await api.put("/resume/me", { summary, content: { summary } });
      setSummary(null);
      reload();
    } catch (cause) {
      setActionError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setActionError(null);
    try {
      setPreview(await api.upload<ImportPreview>("/resume/me/upload", file));
    } catch (cause) {
      setActionError(cause);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="stack"><Skeleton height={120} /><Skeleton height={360} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="No resume yet" />;

  const content = data.content as {
    name?: string;
    headline?: string;
    contact?: Record<string, string>;
    summary?: string;
    skills?: string[];
    projects?: { title: string; tech?: string; description?: string; url?: string }[];
    education?: { degree?: string; institution?: string; years?: string; score?: string }[];
    achievements?: string[];
  };

  const pending = data.suggestions.filter((suggestion) => suggestion.status === "pending");

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Living resume</div>
          <h1>Every line is backed by evidence</h1>
          <p className="lede">
            COMPASS proposes lines from your verified records. Nothing changes until you approve it, and every approval
            creates a new version.
          </p>
        </div>
        <div className="row">
          <button className="btn btn-ghost" onClick={() => void api.download("/resume/me/export.pdf", "compass-resume.pdf")}>Export PDF</button>
          <button className="btn btn-primary" onClick={() => void api.download("/resume/me/export.docx", "compass-resume.docx")}>Export DOCX</button>
        </div>
      </div>

      <ErrorNote error={actionError} />

      <div className="grid cols-3">
        <div className="stat">
          <div className="stat-label">ATS readiness</div>
          <div className="stat-value">{Math.round(data.quality.ats_score)}</div>
          <div style={{ marginTop: 8 }}><Progress value={data.quality.ats_score} /></div>
        </div>
        <div className="stat">
          <div className="stat-label">Completeness</div>
          <div className="stat-value">{Math.round(data.quality.completeness)}%</div>
          <div style={{ marginTop: 8 }}><Progress value={data.quality.completeness} /></div>
        </div>
        <div className="stat">
          <div className="stat-label">Pending suggestions</div>
          <div className="stat-value">{pending.length}</div>
          <div className="stat-hint">Each needs your decision</div>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 380px", alignItems: "start" }}>
        <Card>
          <div className="card-head">
            <div>
              <h2>{content.name ?? "Your resume"}</h2>
              <div style={{ color: "var(--violet-dark)", fontWeight: 600 }}>{content.headline ?? "Add a headline"}</div>
            </div>
            <Badge tone="neutral">Built from records</Badge>
          </div>

          <div style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginBottom: 14 }}>
            {Object.values(content.contact ?? {}).filter(Boolean).join(" · ")}
          </div>

          <h3>Summary</h3>
          {summary === null ? (
            <>
              <p style={{ color: "var(--muted)" }}>{content.summary}</p>
              <button className="btn btn-quiet btn-sm" onClick={() => setSummary(content.summary ?? "")}>Edit summary</button>
            </>
          ) : (
            <div className="stack">
              <textarea className="textarea" value={summary} onChange={(event) => setSummary(event.target.value)} aria-label="Resume summary" />
              <div className="row">
                <button className="btn btn-primary btn-sm" onClick={() => void saveSummary()} disabled={busy}>Save</button>
                <button className="btn btn-quiet btn-sm" onClick={() => setSummary(null)}>Cancel</button>
              </div>
            </div>
          )}

          <h3 style={{ marginTop: 18 }}>Skills</h3>
          <div className="row">
            {(content.skills ?? []).map((skill) => <Badge key={skill} tone="violet">{skill}</Badge>)}
            {(content.skills ?? []).length === 0 && <span style={{ color: "var(--muted)" }}>No evidenced skills yet.</span>}
          </div>

          <h3 style={{ marginTop: 18 }}>Projects</h3>
          {(content.projects ?? []).length === 0 && <p style={{ color: "var(--muted)" }}>Submit a project to add it here.</p>}
          {(content.projects ?? []).map((project) => (
            <div key={project.title} style={{ marginBottom: 12 }}>
              <strong>{project.title}</strong>
              {project.tech && <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{project.tech}</div>}
              <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", margin: "4px 0" }}>{project.description}</p>
              {project.url && <a href={project.url} target="_blank" rel="noreferrer" style={{ fontSize: "var(--text-xs)" }}>{project.url}</a>}
            </div>
          ))}

          <h3 style={{ marginTop: 18 }}>Education</h3>
          {(content.education ?? []).map((item, index) => (
            <div key={index} style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
              {item.degree} — {item.institution} {item.years ? `(${item.years})` : ""} {item.score ? `· ${item.score}` : ""}
            </div>
          ))}
        </Card>

        <div className="stack">
          <Card tight>
            <h3>Suggestions to review</h3>
            {pending.length === 0 && <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No pending suggestions. New evidence creates them.</p>}
            <div className="stack">
              {pending.map((suggestion) => (
                <div key={suggestion.id} className="card tight" style={{ boxShadow: "none" }}>
                  <div style={{ fontWeight: 600, fontSize: "var(--text-sm)" }}>{editing?.id === suggestion.id ? "Edit line" : suggestion.proposed_text}</div>
                  {suggestion.rationale && <div className="meta" style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{suggestion.rationale}</div>}
                  {editing?.id === suggestion.id ? (
                    <div className="stack" style={{ marginTop: 8 }}>
                      <textarea className="textarea" value={editing.text} onChange={(event) => setEditing({ id: suggestion.id, text: event.target.value })} aria-label="Edited resume line" />
                      <div className="row">
                        <button className="btn btn-primary btn-sm" onClick={() => void decide(suggestion.id, "approve", editing.text)} disabled={busy}>Approve edited</button>
                        <button className="btn btn-quiet btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="row" style={{ marginTop: 8 }}>
                      <button className="btn btn-primary btn-sm" onClick={() => void decide(suggestion.id, "approve")} disabled={busy}>Approve</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: suggestion.id, text: suggestion.proposed_text })}>Edit</button>
                      <button className="btn btn-quiet btn-sm" onClick={() => void decide(suggestion.id, "reject")} disabled={busy}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card tight>
            <h3>Quality checks</h3>
            <ul style={{ paddingLeft: 18, fontSize: "var(--text-sm)", color: "var(--muted)" }}>
              {data.quality.issues.length === 0 ? <li>All checks pass.</li> : data.quality.issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
          </Card>

          <Card tight>
            <h3>Import an existing resume</h3>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
              PDF, DOCX, TXT or MD up to 8 MB. Detected skills are suggested, never applied automatically.
            </p>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="input"
              aria-label="Upload resume"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
            {preview && (
              <div className="stack" style={{ marginTop: 10 }}>
                <div className="meta" style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                  {preview.extraction.pages} page(s) · {preview.extraction.method} · {preview.line_count} lines
                </div>
                {preview.extraction.warnings.map((warning) => <div key={warning} className="callout warn">{warning}</div>)}
                <div className="row">
                  {preview.detected_skills.map((skill) => <Badge key={skill.slug} tone="violet">{skill.name} · {Math.round(skill.confidence * 100)}%</Badge>)}
                </div>
                <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{preview.note}</p>
              </div>
            )}
          </Card>

          <Card tight>
            <h3>Suggestion history</h3>
            <div className="list">
              {data.suggestions.filter((suggestion) => suggestion.status !== "pending").slice(0, 5).map((suggestion) => (
                <div className="list-item" key={suggestion.id}>
                  <div>
                    <div style={{ fontSize: "var(--text-sm)" }}>{suggestion.proposed_text}</div>
                    <div className="meta">{formatDate(suggestion.created_at)}</div>
                  </div>
                  <Badge tone={suggestion.status === "approved" ? "mint" : "neutral"}>{suggestion.status}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}

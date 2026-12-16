import { useState } from "react";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Field, Skeleton, formatDate, useApiGet } from "../components/ui";

interface PendingProject {
  id: number;
  title: string;
  student: string;
  description: string;
  github_url: string | null;
  skill_slugs: string[];
  submitted_at: string | null;
}

const CRITERIA = [
  { id: "problem", label: "Problem clarity" },
  { id: "implementation", label: "Implementation depth" },
  { id: "evidence", label: "Evidence and documentation" },
  { id: "quality", label: "Code quality and testing" },
];

export default function FacultyReviews() {
  const { data, error, loading, reload } = useApiGet<PendingProject[]>("/faculty/projects/pending");
  const [active, setActive] = useState<PendingProject | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({ problem: 2, implementation: 2, evidence: 2, quality: 2 });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [result, setResult] = useState<string | null>(null);

  async function review(approve: boolean) {
    if (!active) return;
    setBusy(true);
    setActionError(null);
    try {
      const outcome = await api.post<{ status: string; score: number; awarded_skills: { skill: string; level: number }[] }>(`/projects/${active.id}/review`, {
        rubric: scores,
        note,
        approve,
      });
      setResult(`${outcome.status}: score ${outcome.score}. Evidence recorded for ${outcome.awarded_skills.map((item) => `${item.skill} (level ${item.level})`).join(", ") || "no skills"}.`);
      setActive(null);
      reload();
    } catch (cause) {
      setActionError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Project review</div>
          <h1>Score evidence against a rubric</h1>
          <p className="lede">
            A reviewed project becomes demonstrated competency for the skills it names. Your review is recorded with your
            account and the rubric.
          </p>
        </div>
      </div>

      <ErrorNote error={error} />
      <ErrorNote error={actionError} />
      {result && <div className="callout good">{result}</div>}

      {loading && <Skeleton height={180} />}
      {data && data.length === 0 && <Card><Empty title="No projects waiting">Student submissions appear here.</Empty></Card>}

      <div className="grid cols-2">
        {(data ?? []).map((project) => (
          <Card key={project.id}>
            <div className="spread">
              <div>
                <h3>{project.title}</h3>
                <div className="meta">{project.student} · {formatDate(project.submitted_at)}</div>
              </div>
              <Badge tone="sun">submitted</Badge>
            </div>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 8 }}>{project.description.slice(0, 220)}</p>
            <div className="row">
              {project.skill_slugs.map((slug) => <Badge key={slug} tone="violet">{slug}</Badge>)}
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              {project.github_url && <a className="btn btn-ghost btn-sm" href={project.github_url} target="_blank" rel="noreferrer">Open repository</a>}
              <button className="btn btn-primary btn-sm" onClick={() => { setActive(project); setScores({ problem: 2, implementation: 2, evidence: 2, quality: 2 }); setNote(""); }}>
                Review
              </button>
            </div>
          </Card>
        ))}
      </div>

      {active && (
        <Card>
          <div className="spread">
            <h2>Rubric: {active.title}</h2>
            <button className="btn btn-quiet btn-sm" onClick={() => setActive(null)}>Close</button>
          </div>
          <div className="grid cols-2">
            {CRITERIA.map((criterion) => (
              <Field key={criterion.id} label={criterion.label} htmlFor={`rubric-${criterion.id}`}>
                <input
                  id={`rubric-${criterion.id}`}
                  type="range"
                  min={0}
                  max={4}
                  value={scores[criterion.id] ?? 0}
                  onChange={(event) => setScores((state) => ({ ...state, [criterion.id]: Number(event.target.value) }))}
                />
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{scores[criterion.id]} of 4</span>
              </Field>
            ))}
          </div>
          <Field label="Review note" htmlFor="review-note">
            <textarea id="review-note" className="textarea" value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn btn-primary" onClick={() => void review(true)} disabled={busy}>Approve and record evidence</button>
            <button className="btn btn-ghost" onClick={() => void review(false)} disabled={busy}>Reject</button>
          </div>
        </Card>
      )}
    </div>
  );
}

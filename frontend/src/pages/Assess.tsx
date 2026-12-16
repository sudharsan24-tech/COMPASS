import { useState } from "react";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Field, Modal, Progress, Skeleton, formatDate, useApiGet } from "../components/ui";
import type { Assessment, AssessmentResult, AssessmentSummary } from "../types";

interface Attempt {
  id: number;
  assessment_id: number;
  score: number | null;
  status: string;
  submitted_at: string | null;
  feedback: string | null;
}

export default function Assess() {
  const list = useApiGet<AssessmentSummary[]>("/assessments");
  const attempts = useApiGet<Attempt[]>("/assessments/me/attempts");
  const concepts = useApiGet<{ id: number; name: string; unit: string; subject: string; semester: number }[]>("/students/me/concepts");
  const [active, setActive] = useState<Assessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [generate, setGenerate] = useState({ open: false, conceptId: "", difficulty: "beginner", kind: "quiz", busy: false, error: null as unknown });

  async function openAssessment(id: number) {
    setBusy(true);
    setError(null);
    try {
      const assessment = await api.get<Assessment>(`/assessments/${id}`);
      setActive(assessment);
      setAnswers({});
      setResult(null);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await api.post<AssessmentResult>(`/assessments/${active.id}/submit`, { answers });
      setResult(outcome);
      attempts.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function generateAssessment() {
    setGenerate((state) => ({ ...state, busy: true, error: null }));
    try {
      const assessment = await api.post<Assessment>("/assessments/generate", {
        concept_id: Number(generate.conceptId),
        difficulty: generate.difficulty,
        kind: generate.kind,
        count: 4,
      });
      setGenerate({ open: false, conceptId: "", difficulty: "beginner", kind: "quiz", busy: false, error: null });
      setActive(assessment);
      setAnswers({});
      setResult(null);
      list.reload();
    } catch (cause) {
      setGenerate((state) => ({ ...state, busy: false, error: cause }));
    }
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Assessment and competency</div>
          <h1>Prove the skill, not the memory</h1>
          <p className="lede">
            Objective questions are scored deterministically. Short answers use a key-term rubric. Coding answers are
            flagged for human review: COMPASS does not execute student code.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setGenerate((state) => ({ ...state, open: true }))}>
          Generate practice with AI
        </button>
      </div>

      <ErrorNote error={error} />

      <div className="grid cols-2">
        <Card>
          <div className="card-head"><h2>Available assessments</h2><Badge tone="violet">{list.data?.length ?? 0}</Badge></div>
          {list.loading && <Skeleton height={120} />}
          <ErrorNote error={list.error} />
          {list.data && list.data.length === 0 && <Empty title="No assessments">A faculty member or the AI generator can create one.</Empty>}
          <div className="list">
            {(list.data ?? []).map((item) => (
              <div className="list-item" key={item.id}>
                <div>
                  <div style={{ fontWeight: 650 }}>{item.title}</div>
                  <div className="meta">
                    {item.concept ?? "General"} · {item.question_count} questions · {item.difficulty}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => void openAssessment(item.id)} disabled={busy}>Start</button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="card-head"><h2>Your attempts</h2><button className="btn btn-quiet btn-sm" onClick={attempts.reload}>Refresh</button></div>
          {attempts.loading && <Skeleton height={100} />}
          {attempts.data && attempts.data.length === 0 && <Empty title="No attempts yet">Start with a short quiz on a concept from this semester.</Empty>}
          <div className="list">
            {(attempts.data ?? []).map((attempt) => (
              <div className="list-item" key={attempt.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>Attempt {attempt.id}</div>
                  <div className="meta">{attempt.status} · {formatDate(attempt.submitted_at)}</div>
                  {attempt.feedback && <div className="meta">{attempt.feedback}</div>}
                </div>
                <Badge tone={(attempt.score ?? 0) >= 70 ? "mint" : (attempt.score ?? 0) >= 50 ? "sun" : "coral"}>
                  {attempt.score ?? 0}%
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Modal open={active !== null} onClose={() => setActive(null)} title={active?.title ?? "Assessment"}>
        {active && (
          <div className="stack">
            <div className="row">
              <Badge tone="violet">{active.difficulty}</Badge>
              <Badge tone="neutral">{active.generated_by === "qwen3" ? "Generated by local model" : "Curated"}</Badge>
              {active.concept && <Badge tone="mint">{active.concept}</Badge>}
            </div>

            {result ? (
              <div className="stack">
                <div className="spread">
                  <h3>Result</h3>
                  <Badge tone={result.score >= 70 ? "mint" : result.score >= 50 ? "sun" : "coral"}>{result.score}%</Badge>
                </div>
                <Progress value={result.score} />
                <p>{result.feedback}</p>
                {result.awarded_skills.length > 0 && (
                  <div className="callout good">
                    Evidence recorded for: {result.awarded_skills.map((skill) => `${skill.skill} (level ${skill.level})`).join(", ")}.
                    Readiness and roadmap update on your next view.
                  </div>
                )}
                {result.needs_review && <div className="callout warn">A coding answer needs human review before it counts.</div>}
                <div className="stack">
                  {active.questions.map((question) => {
                    const detail = result.per_question[String(question.id)];
                    return (
                      <div key={question.id} className="card tight">
                        <div className="spread">
                          <strong>Q{question.position}</strong>
                          <Badge tone={detail && detail.score >= 0.6 ? "mint" : "coral"}>{Math.round((detail?.score ?? 0) * 100)}%</Badge>
                        </div>
                        <p style={{ fontSize: "var(--text-sm)", margin: "6px 0" }}>{question.prompt}</p>
                        <div className="meta">{detail?.reason}</div>
                      </div>
                    );
                  })}
                </div>
                <button className="btn btn-primary" onClick={() => setActive(null)}>Close</button>
              </div>
            ) : (
              <div className="stack">
                {active.questions.map((question) => (
                  <div className="card tight" key={question.id}>
                    <div className="spread" style={{ marginBottom: 8 }}>
                      <strong>Q{question.position}</strong>
                      <div className="row">
                        <Badge tone="neutral">{question.kind}</Badge>
                        {question.skill_slugs.map((slug) => <Badge key={slug} tone="violet">{slug}</Badge>)}
                      </div>
                    </div>
                    <p style={{ fontSize: "var(--text-sm)" }}>{question.prompt}</p>
                    {question.kind === "mcq" ? (
                      <div className="stack" role="radiogroup" aria-label={`Answers for question ${question.position}`}>
                        {(question.options ?? []).map((option) => (
                          <label key={option} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--text-sm)" }}>
                            <input
                              type="radio"
                              name={`q-${question.id}`}
                              checked={answers[String(question.id)] === option}
                              onChange={() => setAnswers((current) => ({ ...current, [String(question.id)]: option }))}
                            />
                            {option}
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        className="textarea"
                        aria-label={`Answer for question ${question.position}`}
                        rows={question.kind === "coding" ? 8 : 4}
                        value={answers[String(question.id)] ?? ""}
                        onChange={(event) => setAnswers((current) => ({ ...current, [String(question.id)]: event.target.value }))}
                        placeholder={question.kind === "coding" ? "Paste your function. It is checked statically and reviewed by a person." : "Write your answer with an example."}
                      />
                    )}
                  </div>
                ))}
                <div className="spread">
                  <button className="btn btn-ghost" onClick={() => setActive(null)}>Cancel</button>
                  <button className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
                    {busy ? "Scoring" : "Submit answers"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={generate.open} onClose={() => setGenerate((state) => ({ ...state, open: false }))} title="Generate a practice assessment">
        <div className="stack">
          <div className="callout">
            The local model drafts the questions. They are validated before use, and skill links are limited to known
            skills. Generated questions are practice, not official examination content.
          </div>
          <Field label="Concept" htmlFor="gen-concept">
            <select
              id="gen-concept"
              className="select"
              value={generate.conceptId}
              onChange={(event) => setGenerate((state) => ({ ...state, conceptId: event.target.value }))}
            >
              <option value="">Choose a concept</option>
              {(concepts.data ?? []).map((concept) => (
                <option key={concept.id} value={concept.id}>{concept.subject} · {concept.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Format" htmlFor="gen-kind">
            <select id="gen-kind" className="select" value={generate.kind} onChange={(event) => setGenerate((state) => ({ ...state, kind: event.target.value }))}>
              <option value="quiz">Multiple choice</option>
              <option value="short">Short answer</option>
              <option value="scenario">Scenario</option>
            </select>
          </Field>
          <Field label="Difficulty" htmlFor="gen-difficulty">
            <select id="gen-difficulty" className="select" value={generate.difficulty} onChange={(event) => setGenerate((state) => ({ ...state, difficulty: event.target.value }))}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </Field>
          <ErrorNote error={generate.error} />
          <button className="btn btn-primary" disabled={!generate.conceptId || generate.busy} onClick={() => void generateAssessment()}>
            {generate.busy ? "Generating with qwen3:4b" : "Generate"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

import { useState } from "react";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Field, Progress, Skeleton, formatDate, useApiGet } from "../components/ui";
import type { InterviewSession } from "../types";

interface StartResponse {
  id: number;
  mode: string;
  role: string | null;
  current_index: number;
  first_question: string | null;
  note: string;
}

interface TurnFeedback {
  turn_index: number;
  score: number;
  feedback: string;
  session_status: string;
  session_score: number | null;
}

export default function InterviewPage() {
  const history = useApiGet<{ id: number; mode: string; status: string; score: number | null; created_at: string | null }[]>("/interviews/me/history");
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [started, setStarted] = useState<StartResponse | null>(null);
  const [mode, setMode] = useState("technical");
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<TurnFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function start() {
    setBusy(true);
    setError(null);
    setFeedback(null);
    setAnswer("");
    try {
      const created = await api.post<StartResponse>("/interviews/start", { mode, count: 4 });
      setStarted(created);
      setSession(await api.get<InterviewSession>(`/interviews/${created.id}`));
      history.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<TurnFeedback>(`/interviews/${session.id}/answer`, { answer });
      setFeedback(result);
      setSession(await api.get<InterviewSession>(`/interviews/${session.id}`));
      setAnswer("");
      if (result.session_status === "completed") history.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  const currentTurn = session?.turns.find((turn) => turn.index === session.current_index);
  const completed = session?.status === "completed";

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Interview practice</div>
          <h1>Say it clearly, then measure it</h1>
          <p className="lede">
            Questions come from your target role and its skills. Answers are scored on key-term coverage, length and
            structure, with qualitative feedback from the local model. These are not real company questions.
          </p>
        </div>
        <div className="row">
          <select className="select" aria-label="Interview mode" value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="technical">Technical</option>
            <option value="hr">HR</option>
            <option value="behavioral">Behavioural</option>
            <option value="mixed">Mixed</option>
          </select>
          <button className="btn btn-primary" onClick={() => void start()} disabled={busy}>{busy ? "Preparing" : "Start session"}</button>
        </div>
      </div>

      <ErrorNote error={error} />

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 340px", alignItems: "start" }}>
        <Card>
          {!started && <Empty title="No active session">Start a session to receive role-based questions.</Empty>}
          {started && session && (
            <div className="stack">
              <div className="spread">
                <div>
                  <h2>{session.mode} interview</h2>
                  <div className="meta">Question {(session.current_index + 1).toString()} of {session.turns.length}</div>
                </div>
                <Badge tone={completed ? "mint" : "violet"}>{session.status}</Badge>
              </div>
              <Progress value={(session.current_index / Math.max(session.turns.length, 1)) * 100} />

              {currentTurn && !completed && (
                <>
                  <div className="callout" style={{ fontSize: "var(--text-md)" }}>{currentTurn.question}</div>
                  <Field label="Your answer" htmlFor="answer" hint="Use situation, action and result. Name the tools you would use.">
                    <textarea id="answer" className="textarea" value={answer} onChange={(event) => setAnswer(event.target.value)} rows={7} />
                  </Field>
                  <div className="spread">
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{answer.trim().split(/\s+/).filter(Boolean).length} words</span>
                    <button className="btn btn-primary" onClick={() => void submit()} disabled={busy || answer.trim().length < 3}>
                      {busy ? "Scoring" : "Submit answer"}
                    </button>
                  </div>
                </>
              )}

              {feedback && (
                <div className="card tight" style={{ borderColor: "var(--line-strong)", boxShadow: "none" }}>
                  <div className="spread">
                    <strong>Feedback for question {feedback.turn_index + 1}</strong>
                    <Badge tone={feedback.score >= 70 ? "mint" : feedback.score >= 50 ? "sun" : "coral"}>{feedback.score}</Badge>
                  </div>
                  <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", margin: "6px 0 0" }}>{feedback.feedback}</p>
                </div>
              )}

              {completed && (
                <div className="callout good">
                  Session complete. Average score {session.score ?? 0}. {session.feedback}
                </div>
              )}

              <div className="stack" style={{ marginTop: 8 }}>
                <h3>Session transcript</h3>
                {session.turns.map((turn) => (
                  <div key={turn.index} className="card tight" style={{ boxShadow: "none" }}>
                    <div className="spread">
                      <strong style={{ fontSize: "var(--text-sm)" }}>Q{turn.index + 1}. {turn.question}</strong>
                      {turn.score !== null && <Badge tone="neutral">{turn.score}</Badge>}
                    </div>
                    {turn.answer && <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", margin: "6px 0 0" }}>{turn.answer}</p>}
                    {turn.feedback && <div className="meta" style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{turn.feedback}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card>
          <h2>History</h2>
          {history.loading && <Skeleton height={100} />}
          {history.data && history.data.length === 0 && <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No sessions yet.</p>}
          <div className="list">
            {(history.data ?? []).map((item) => (
              <div className="list-item" key={item.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>{item.mode} session</div>
                  <div className="meta">{formatDate(item.created_at)} · {item.status}</div>
                </div>
                <Badge tone={(item.score ?? 0) >= 70 ? "mint" : "neutral"}>{item.score ?? "—"}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

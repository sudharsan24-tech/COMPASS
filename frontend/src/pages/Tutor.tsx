import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, ErrorNote, Field, useApiGet } from "../components/ui";
import type { TutorAnswer } from "../types";

interface ConceptOption {
  id: number;
  name: string;
  unit: string;
  subject: string;
  semester: number;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: TutorAnswer["sources"];
  latency?: number;
  grounded?: boolean;
}

const SUGGESTIONS = [
  "Why does Dijkstra need non-negative edge weights?",
  "Where is a hash table used in a production backend?",
  "Explain database isolation levels with a booking example.",
  "Which project would prove that I understand retrieval?",
];

export default function Tutor() {
  const [params, setParams] = useSearchParams();
  const conceptParam = params.get("concept");
  const { data: concepts } = useApiGet<ConceptOption[]>("/students/me/concepts");
  const [conceptId, setConceptId] = useState<string>(conceptParam ?? "");
  const [difficulty, setDifficulty] = useState("beginner");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (conceptParam) {
      setConceptId(conceptParam);
      setParams({ concept: conceptParam }, { replace: true });
    }
  }, [conceptParam, setParams]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const grouped = useMemo(() => {
    const bySemester = new Map<number, ConceptOption[]>();
    for (const concept of concepts ?? []) {
      const list = bySemester.get(concept.semester) ?? [];
      list.push(concept);
      bySemester.set(concept.semester, list);
    }
    return Array.from(bySemester.entries()).sort((a, b) => a[0] - b[0]);
  }, [concepts]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    setQuestion("");
    try {
      const answer = await api.post<TutorAnswer>("/tutor/chat", {
        question: trimmed,
        concept_id: conceptId ? Number(conceptId) : null,
        conversation_id: conversationId,
        difficulty,
      });
      setConversationId(answer.conversation_id);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer.answer, sources: answer.sources, latency: answer.latency_ms, grounded: answer.grounded },
      ]);
    } catch (cause) {
      setError(cause);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: "The study companion could not answer. Check that Ollama is running, then try again." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">AI study companion</div>
          <h1>Understand the concept, then the industry</h1>
          <p className="lede">
            Local Qwen3 with retrieval over curriculum and industry notes. Every sourced sentence carries a citation.
            Generated examples are labelled.
          </p>
        </div>
        <Badge tone="mint">Runs locally on Ollama</Badge>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 1fr) 300px", alignItems: "start" }}>
        <Card className="flush" style={{ padding: 20 }}>
          <div className="chat">
            {messages.length === 0 && (
              <div className="callout">
                Ask about the concept you are studying. The companion can use your semester, target role and past evidence
                to shape the explanation.
                <div className="row" style={{ marginTop: 10 }}>
                  {SUGGESTIONS.map((item) => (
                    <button key={item} className="btn btn-ghost btn-sm" onClick={() => void send(item)}>{item}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`msg ${message.role}`}>
                {message.content}
                {message.sources && message.sources.length > 0 && (
                  <div className="sources">
                    {message.sources.map((source) => (
                      <span key={source.id}>
                        [{source.id}] {source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}
                        {" "}({source.heading || source.source_type})
                      </span>
                    ))}
                  </div>
                )}
                {message.role === "assistant" && (
                  <div style={{ marginTop: 6, fontSize: 11, color: "var(--muted)" }}>
                    {message.grounded ? "Grounded in retrieved sources" : "No matching source retrieved"} · {message.latency} ms
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="msg assistant"><span className="spinner" /> Thinking with the local model…</div>}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send(question);
            }}
            className="stack"
            style={{ marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 14 }}
          >
            <Field label="Your question" htmlFor="question">
              <textarea
                id="question"
                className="textarea"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask about a concept, an industry use, or what to build next."
                maxLength={4000}
              />
            </Field>
            <ErrorNote error={error} />
            <div className="spread">
              <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                {conversationId ? `Conversation ${conversationId}` : "New conversation"} · Model qwen3:4b
              </span>
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Waiting" : "Send"}</button>
            </div>
          </form>
        </Card>

        <div className="stack">
          <Card tight>
            <Field label="Concept context" htmlFor="concept">
              <select id="concept" className="select" value={conceptId} onChange={(event) => setConceptId(event.target.value)}>
                <option value="">No specific concept</option>
                {grouped.map(([semester, items]) => (
                  <optgroup key={semester} label={`Semester ${semester}`}>
                    {items.map((concept) => (
                      <option key={concept.id} value={concept.id}>{concept.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
          </Card>
          <Card tight>
            <Field label="Explanation level" htmlFor="difficulty">
              <select id="difficulty" className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </Field>
          </Card>
          <Card tight>
            <h3>How the answer is built</h3>
            <ol style={{ paddingLeft: 18, color: "var(--muted)", fontSize: "var(--text-sm)" }}>
              <li>MiniLM embeds the question.</li>
              <li>Hybrid retrieval selects curriculum and industry chunks.</li>
              <li>Qwen3 answers with an instruction to cite sources.</li>
              <li>Citations are checked against the retrieved chunks.</li>
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}

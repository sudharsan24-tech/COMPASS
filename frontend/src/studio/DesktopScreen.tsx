import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../services/api";
import type { StudioState, TutorAnswer } from "../types";

/**
 * In-world desktop interface rendered inside the Studio monitor.
 *
 * The root is a fixed 640 × 360 logical frame (16:9). The monitor plane is
 * 1.0 × 0.5625 world metres and the Drei <Html transform> uses
 * distanceFactor={400 / 640 = 0.625}, so 640 px maps to exactly 1.0 m and
 * 360 px maps to 0.5625 m. All content is clipped by `overflow: hidden`, long
 * answers scroll inside `.desktop-body`, and long words wrap. Nothing can
 * extend beyond the monitor bezel.
 */

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: TutorAnswer["sources"];
  grounded?: boolean;
  latency?: number;
}

const SUGGESTIONS = [
  "Where is SQL used in industry analytics?",
  "Which project proves retrieval skills?",
];

function Content({ text }: { text: string }) {
  const parts = text.split(/```/);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <pre key={index}>{part.replace(/^[a-zA-Z0-9_-]*\n/, "").trimEnd()}</pre>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

export default function DesktopScreen({ data }: { data: StudioState | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = body.scrollHeight;
  }, [messages, busy]);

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
        conversation_id: conversationId,
        difficulty: "beginner",
      });
      setConversationId(answer.conversation_id);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer.answer, sources: answer.sources, grounded: answer.grounded, latency: answer.latency_ms },
      ]);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "The study companion is not reachable. Check that Ollama is running.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="desktop-screen" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      <div className="desktop-top">
        <span className="desktop-dot" aria-hidden="true" />
        <strong style={{ color: "#14213d", fontWeight: 700 }}>COMPASS</strong>
        <span>Study companion</span>
        <span style={{ marginLeft: "auto" }}>qwen3:4b · local</span>
      </div>
      <div className="desktop-body" ref={bodyRef}>
        {messages.length === 0 && (
          <>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#14213d", marginBottom: 2 }}>
              {data ? `${data.student.name.split(" ")[0]}'s route` : "Your route"}
            </div>
            <div style={{ fontSize: 11.5, color: "#526078", marginBottom: 8 }}>
              {data
                ? `Semester ${data.student.semester} · ${data.target_role ?? "No target role"} · ${data.evidence_count} evidence records · ${data.achievements.length} verified skills`
                : "Loading your profile"}
            </div>
            <div style={{ height: 6, background: "#e3e9f3", borderRadius: 9, marginBottom: 10, overflow: "hidden" }}>
              <div
                style={{
                  height: 6,
                  width: `${Math.min(100, (data?.achievements.length ?? 0) * 12)}%`,
                  background: "linear-gradient(90deg,#635BFF,#14B8A6)",
                  borderRadius: 9,
                }}
              />
            </div>
            <div style={{ fontSize: 12.5, color: "#526078", marginBottom: 8 }}>
              Ask about a concept, an industry use, or what to build next. Answers cite retrieved sources.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="desktop-send"
                  style={{ background: "#eeebff", color: "#4b44d6" }}
                  onClick={() => void send(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`desktop-msg ${message.role}`}>
            <Content text={message.content} />
            {message.role === "assistant" && (
              <div className="desktop-meta">
                {message.grounded ? "Grounded in sources" : "No matching source retrieved"} · {message.latency} ms
                {message.sources && message.sources.length > 0 && (
                  <div style={{ marginTop: 3 }}>
                    {message.sources.slice(0, 3).map((source) => (
                      <div key={source.id}>[{source.id}] {source.title}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="desktop-meta">Thinking with the local model…</div>}
        {error && <div className="desktop-error" role="alert">{error}</div>}
      </div>
      <form
        className="desktop-foot"
        onSubmit={(event) => {
          event.preventDefault();
          void send(question);
        }}
      >
        <input
          className="desktop-input"
          aria-label="Ask the study companion"
          placeholder="Ask about a concept or what to build next…"
          value={question}
          maxLength={2000}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button className="desktop-send" type="submit" disabled={busy || !question.trim()}>
          {busy ? "…" : "Send"}
        </button>
      </form>
    </div>
  );
}

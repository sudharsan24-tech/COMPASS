import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Skeleton, useApiGet } from "../components/ui";
import type { Concept, TutorSource } from "../types";

interface IndustryAnswer {
  concept: string;
  answer: string;
  sources: TutorSource[];
  grounded: boolean;
  latency_ms: number;
  degraded: boolean;
}

export default function ConceptView() {
  const { conceptId } = useParams();
  const { data, error, loading } = useApiGet<Concept>(`/catalog/concepts/${conceptId}`);
  const [industry, setIndustry] = useState<IndustryAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState<unknown>(null);

  async function explain() {
    setBusy(true);
    setAiError(null);
    try {
      setIndustry(await api.post<IndustryAnswer>(`/tutor/industry-application/${conceptId}`));
    } catch (cause) {
      setAiError(cause);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="stack"><Skeleton height={140} /><Skeleton height={260} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="Concept not found" />;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Unit {data.unit.number} · {data.subject.title}</div>
          <h1>{data.name}</h1>
          <p className="lede">{data.description}</p>
        </div>
        <div className="row">
          <Link to={`/curriculum/${data.subject.id}`} className="btn btn-ghost">Subject</Link>
          <Link to={`/tutor?concept=${data.id}`} className="btn btn-primary">Study companion</Link>
        </div>
      </div>

      <div className="grid cols-2">
        <Card>
          <h2>What you should be able to do</h2>
          <p style={{ color: "var(--muted)" }}>{data.learning_outcome ?? "No learning outcome recorded for this concept."}</p>
          {data.industry_note && (
            <>
              <h3 style={{ marginTop: 16 }}>Curriculum industry note</h3>
              <p style={{ color: "var(--muted)" }}>{data.industry_note}</p>
            </>
          )}
          <Badge tone={data.subject.verification_status === "faculty_reviewed" ? "mint" : "sun"}>
            {data.subject.verification_status === "faculty_reviewed" ? "Faculty reviewed" : "Unverified example"}
          </Badge>
        </Card>

        <Card>
          <h2>Skills this concept builds</h2>
          {data.skills.length === 0 ? (
            <Empty title="No skill link yet">Run curriculum embedding or ask a faculty member to map this concept.</Empty>
          ) : (
            <div className="list">
              {data.skills.map((skill) => (
                <div className="list-item" key={skill.slug}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{skill.name}</div>
                    <div className="meta">Similarity {skill.strength.toFixed(2)} · {skill.method}</div>
                  </div>
                  <Badge tone="violet">Linked</Badge>
                </div>
              ))}
            </div>
          )}
          <Link to="/skills" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }}>Add to my skills</Link>
        </Card>
      </div>

      <Card>
        <div className="spread" style={{ flexWrap: "wrap" }}>
          <div>
            <h2>Where industry uses it</h2>
            <p className="lede" style={{ margin: 0 }}>Grounded answer from local Qwen3 over the COMPASS knowledge base, with cited sources.</p>
          </div>
          <button className="btn btn-coral" onClick={explain} disabled={busy}>
            {busy ? "Thinking" : "Explain the industry use"}
          </button>
        </div>
        <ErrorNote error={aiError} />
        {industry && (
          <div className="stack" style={{ marginTop: 16 }}>
            {!industry.grounded && <div className="callout warn">No curriculum or knowledge source matched this concept, so the answer is general guidance.</div>}
            <div className="msg assistant" style={{ maxWidth: "100%" }}>{industry.answer}</div>
            <div className="row" style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
              <span>{industry.latency_ms} ms</span>
              {industry.sources.map((source) => (
                <span key={source.id} className="badge badge-neutral">
                  [{source.id}] {source.title}{source.cited ? "" : " (retrieved)"}
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

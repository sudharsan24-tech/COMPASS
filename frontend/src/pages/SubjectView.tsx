import { Link, useParams } from "react-router-dom";
import { Badge, Card, Empty, ErrorNote, Skeleton, useApiGet } from "../components/ui";
import type { SubjectDetail } from "../types";

export default function SubjectView() {
  const { subjectId } = useParams();
  const { data, error, loading } = useApiGet<SubjectDetail>(`/catalog/subjects/${subjectId}`);

  if (loading) return <div className="stack"><Skeleton height={120} /><Skeleton height={260} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="Subject not found" />;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Semester {data.semester} · {data.code}</div>
          <h1>{data.title}</h1>
          <p className="lede">{data.description}</p>
          <div className="row" style={{ marginTop: 10 }}>
            <Badge tone={data.verification_status === "faculty_reviewed" ? "mint" : "sun"}>
              {data.verification_status === "faculty_reviewed" ? "Faculty reviewed" : "Unverified example"}
            </Badge>
            {data.credits && <Badge tone="neutral">{data.credits} credits</Badge>}
            {data.source_ref && <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.source_ref}</span>}
          </div>
        </div>
        <Link to="/curriculum" className="btn btn-ghost">Back to curriculum</Link>
      </div>

      {data.learning_outcomes && data.learning_outcomes.length > 0 && (
        <Card>
          <h2>Learning outcomes</h2>
          <ul style={{ margin: "8px 0 0", color: "var(--muted)" }}>
            {data.learning_outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}
          </ul>
        </Card>
      )}

      <div className="grid cols-2">
        {data.units.map((unit) => (
          <Card key={unit.id}>
            <div className="spread" style={{ marginBottom: 10 }}>
              <h3>Unit {unit.number}: {unit.title}</h3>
              {unit.hours && <Badge tone="neutral">{unit.hours}h</Badge>}
            </div>
            <div className="list">
              {unit.concepts.map((concept) => (
                <div className="list-item" key={concept.id}>
                  <div>
                    <Link to={`/concepts/${concept.id}`} style={{ fontWeight: 650 }}>{concept.name}</Link>
                    {concept.learning_outcome && <div className="meta">{concept.learning_outcome}</div>}
                  </div>
                  <Link to={`/tutor?concept=${concept.id}`} className="btn btn-ghost btn-sm">Ask AI</Link>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

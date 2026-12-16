import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Card, Empty, ErrorNote, Skeleton, useApiGet } from "../components/ui";
import type { Subject } from "../types";

export default function Curriculum() {
  const { data, error, loading } = useApiGet<Subject[]>("/catalog/subjects");
  const [semester, setSemester] = useState<number | "all">("all");

  const semesters = useMemo(() => Array.from(new Set((data ?? []).map((subject) => subject.semester))).sort(), [data]);
  const filtered = (data ?? []).filter((subject) => semester === "all" || subject.semester === semester);

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Curriculum intelligence</div>
          <h1>Your subjects, unit by unit</h1>
          <p className="lede">
            Each concept links to the industry skills it builds. Items marked unverified are a structural example,
            not an official syllabus.
          </p>
        </div>
        <div className="tabs" role="tablist" aria-label="Filter by semester">
          <button role="tab" className="tab" aria-selected={semester === "all"} onClick={() => setSemester("all")}>All</button>
          {semesters.map((value) => (
            <button key={value} role="tab" className="tab" aria-selected={semester === value} onClick={() => setSemester(value)}>
              Sem {value}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="grid cols-3"><Skeleton height={160} /><Skeleton height={160} /><Skeleton height={160} /></div>}
      <ErrorNote error={error} />

      {!loading && filtered.length === 0 && <Card><Empty title="No subjects yet">A faculty member can import curriculum documents.</Empty></Card>}

      <div className="grid cols-3">
        {filtered.map((subject) => (
          <Link to={`/curriculum/${subject.id}`} key={subject.id} style={{ textDecoration: "none", color: "inherit" }}>
            <Card className="subject-card">
              <div className="spread" style={{ marginBottom: 10 }}>
                <Badge tone="violet">{subject.code}</Badge>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Semester {subject.semester}</span>
              </div>
              <h3>{subject.title}</h3>
              <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 6, minHeight: 44 }}>
                {subject.description?.slice(0, 120) ?? "No description recorded."}
              </p>
              <div className="spread" style={{ marginTop: 12 }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{subject.concept_count} concepts</span>
                <Badge tone={subject.verification_status === "faculty_reviewed" ? "mint" : "sun"}>
                  {subject.verification_status === "faculty_reviewed" ? "Faculty reviewed" : "Unverified example"}
                </Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

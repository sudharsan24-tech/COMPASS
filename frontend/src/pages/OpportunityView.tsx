import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Skeleton, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { OpportunityDetail } from "../types";

export default function OpportunityView() {
  const { opportunityId } = useParams();
  const { data, error, loading, reload } = useApiGet<OpportunityDetail>(`/opportunities/${opportunityId}`);
  const [actionError, setActionError] = useState<unknown>(null);

  async function bookmark() {
    try {
      await api.post(`/opportunities/${opportunityId}/bookmark`);
      reload();
    } catch (cause) {
      setActionError(cause);
    }
  }

  async function track(status: string) {
    try {
      await api.post(`/opportunities/${opportunityId}/application`, { status });
      reload();
    } catch (cause) {
      setActionError(cause);
    }
  }

  if (loading) return <div className="stack"><Skeleton height={140} /><Skeleton height={300} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="Opportunity not found" />;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">{data.kind === "campus" ? "Campus drive" : "External listing"} · {data.company}</div>
          <h1>{data.title}</h1>
          <div className="row" style={{ marginTop: 8 }}>
            <Badge tone={STATUS_TONE[data.eligibility.status] ?? "neutral"}>{data.eligibility.status.replace("_", " ")}</Badge>
            <Badge tone="neutral">{data.location ?? "Location not published"}</Badge>
            {data.employment_type && <Badge tone="neutral">{data.employment_type}</Badge>}
            {data.is_remote && <Badge tone="mint">Remote</Badge>}
          </div>
        </div>
        <div className="row">
          <Link to="/opportunities" className="btn btn-ghost">Back</Link>
          <a href={data.apply_url} target="_blank" rel="noreferrer" className="btn btn-primary">Open official application</a>
        </div>
      </div>

      <ErrorNote error={actionError} />

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) 340px", alignItems: "start" }}>
        <Card>
          <h2>Role description</h2>
          {data.description ? (
            <div style={{ whiteSpace: "pre-wrap", color: "var(--muted)", fontSize: "var(--text-sm)" }}>{data.description}</div>
          ) : (
            <p className="lede">The source did not publish a description.</p>
          )}
        </Card>

        <div className="stack">
          <Card tight>
            <h3>Eligibility</h3>
            <ul style={{ paddingLeft: 18, fontSize: "var(--text-sm)", color: "var(--muted)" }}>
              {data.eligibility.reasons.map((reason) => <li key={reason}>{reason}</li>)}
              {data.eligibility.failed.map((reason) => <li key={reason} style={{ color: "var(--danger)" }}>{reason}</li>)}
            </ul>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
          </Card>

          <Card tight>
            <h3>Source</h3>
            <div style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
              <div>Source: {data.source ?? "Institution"}</div>
              <div>Listed: {formatDate(data.posted_at)}</div>
              <div>Synced: {formatDate(data.synced_at)}</div>
              <div>Closes: {formatDate(data.deadline)}</div>
              {data.ctc && <div>CTC: {data.ctc}</div>}
              {data.vacancies !== null && <div>Vacancies: {data.vacancies}</div>}
            </div>
            {data.rounds && data.rounds.length > 0 && (
              <>
                <h3 style={{ marginTop: 12 }}>Rounds</h3>
                <ol style={{ paddingLeft: 18, fontSize: "var(--text-sm)", color: "var(--muted)" }}>
                  {data.rounds.map((round) => <li key={round.name}>{round.name}</li>)}
                </ol>
              </>
            )}
            {data.required_skills && data.required_skills.length > 0 && (
              <>
                <h3 style={{ marginTop: 12 }}>Skills mentioned</h3>
                <div className="row">{data.required_skills.map((slug) => <Badge key={slug} tone="violet">{slug}</Badge>)}</div>
              </>
            )}
          </Card>

          <Card tight>
            <h3>Your tracking</h3>
            <div className="stack">
              <button className="btn btn-ghost" onClick={() => void bookmark()}>
                {data.bookmarked ? "Remove bookmark" : "Save this opportunity"}
              </button>
              <select className="select" aria-label="Application status" value={data.application_status ?? ""} onChange={(event) => event.target.value && void track(event.target.value)}>
                <option value="">Set application status</option>
                {["interested", "applied", "screening", "interview", "selected", "rejected", "withdrawn"].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                COMPASS never submits an application for you. Use the official link.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Skeleton, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { OpportunityRow, RecommendedResponse } from "../types";

interface Source {
  name: string;
  kind: string;
  health: string;
  enabled: boolean;
  last_success_at: string | null;
  last_error: string | null;
}

interface SyncRun {
  id: number;
  status: string;
  fetched: number;
  created: number;
  updated: number;
  message: string | null;
  started_at: string | null;
}

const STATUSES = ["interested", "applied", "screening", "interview", "selected", "rejected", "withdrawn"];

export default function Opportunities() {
  const recommended = useApiGet<RecommendedResponse>("/opportunities/recommended?limit=24");
  const sources = useApiGet<Source[]>("/opportunities/sources");
  const runs = useApiGet<SyncRun[]>("/opportunities/sync/runs");
  const [kind, setKind] = useState<"all" | "job" | "campus">("all");
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [syncing, setSyncing] = useState(false);
  const [query, setQuery] = useState("");

  async function sync() {
    setSyncing(true);
    setError(null);
    try {
      await api.post("/opportunities/sync");
      recommended.reload();
      sources.reload();
      runs.reload();
    } catch (cause) {
      setError(cause);
    } finally {
      setSyncing(false);
    }
  }

  async function bookmark(row: OpportunityRow) {
    try {
      await api.post(`/opportunities/${row.id}/bookmark`);
      recommended.reload();
    } catch (cause) {
      setError(cause);
    }
  }

  async function track(row: OpportunityRow, status: string) {
    try {
      await api.post(`/opportunities/${row.id}/application`, { status });
      recommended.reload();
    } catch (cause) {
      setError(cause);
    }
  }

  const rows = (recommended.data?.opportunities ?? []).filter((row) => {
    if (kind !== "all" && row.kind !== kind) return false;
    if (onlyEligible && row.eligibility !== "eligible") return false;
    if (query && !`${row.company} ${row.title}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Opportunity intelligence</div>
          <h1>Live roles and campus drives</h1>
          <p className="lede">
            External listings come from the Greenhouse public API and are labelled with their source and sync time.
            Eligibility is computed by rules from your stored profile, never by the AI model.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => void sync()} disabled={syncing}>
          {syncing ? "Synchronising" : "Refresh sources"}
        </button>
      </div>

      <ErrorNote error={error} />

      <Card tight>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="tabs" role="tablist" aria-label="Opportunity kind">
            {(["all", "job", "campus"] as const).map((value) => (
              <button key={value} role="tab" className="tab" aria-selected={kind === value} onClick={() => setKind(value)}>
                {value === "all" ? "All" : value === "job" ? "Jobs" : "Campus"}
              </button>
            ))}
          </div>
          <div className="row">
            <input className="input" style={{ maxWidth: 220 }} placeholder="Search company or title" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search opportunities" />
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--text-sm)" }}>
              <input type="checkbox" checked={onlyEligible} onChange={(event) => setOnlyEligible(event.target.checked)} />
              Confirmed eligible only
            </label>
          </div>
        </div>
      </Card>

      {recommended.loading && <div className="grid cols-2"><Skeleton height={160} /><Skeleton height={160} /></div>}
      {rows.length === 0 && !recommended.loading && <Card><Empty title="No matching opportunities">Try a refresh, or widen the filters.</Empty></Card>}

      <div className="grid cols-2">
        {rows.map((row) => (
          <Card key={`${row.kind}-${row.id}`}>
            <div className="spread" style={{ alignItems: "flex-start" }}>
              <div>
                <div className="row" style={{ marginBottom: 6 }}>
                  <Badge tone={STATUS_TONE[row.eligibility] ?? "neutral"}>{row.eligibility.replace("_", " ")}</Badge>
                  <Badge tone={row.kind === "campus" ? "coral" : "neutral"}>{row.kind === "campus" ? "Institution" : "Greenhouse"}</Badge>
                </div>
                <h3 style={{ fontSize: "1rem" }}>{row.title}</h3>
                <div style={{ color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                  {row.company}{row.location ? ` · ${row.location}` : ""}{row.is_remote ? " · Remote" : ""}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontWeight: 800, color: "var(--navy)", fontSize: "1.2rem" }}>{row.score}</div>
                <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: "0.1em" }}>MATCH</div>
              </div>
            </div>

            <div className="row" style={{ marginTop: 10, fontSize: "var(--text-xs)", color: "var(--muted)" }}>
              <span>Closes {formatDate(row.deadline)}</span>
              {row.ctc && <span>CTC {row.ctc}</span>}
              {row.vacancies !== null && <span>{row.vacancies} vacancies</span>}
            </div>

            {row.missing_skills.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="stat-label">Preparation needed</div>
                <div className="row">{row.missing_skills.map((slug) => <Badge key={slug} tone="coral">{slug}</Badge>)}</div>
              </div>
            )}

            <div className="spread" style={{ marginTop: 12, flexWrap: "wrap", gap: 8 }}>
              <div className="row">
                <Link to={`/opportunities/${row.id}`} className="btn btn-ghost btn-sm">Details</Link>
                <a href={row.apply_url} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">Apply on source</a>
                <button className="btn btn-quiet btn-sm" onClick={() => void bookmark(row)}>
                  {row.bookmarked ? "Saved" : "Save"}
                </button>
              </div>
              <select
                className="select"
                style={{ maxWidth: 150 }}
                aria-label="Application status"
                value={row.application_status ?? ""}
                onChange={(event) => event.target.value && void track(row, event.target.value)}
              >
                <option value="">Track status</option>
                {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid cols-2">
        <Card>
          <h2>Source health</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>A failed source never deactivates existing listings.</p>
          <div className="list">
            {(sources.data ?? []).map((source) => (
              <div className="list-item" key={source.name}>
                <div>
                  <div style={{ fontWeight: 600 }}>{source.name}</div>
                  <div className="meta">Last success {formatDate(source.last_success_at)}{source.last_error ? ` · ${source.last_error.slice(0, 80)}` : ""}</div>
                </div>
                <Badge tone={source.health === "healthy" ? "mint" : source.health === "failing" ? "coral" : "sun"}>{source.health}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Sync history</h2>
          <div className="list">
            {(runs.data ?? []).slice(0, 6).map((run) => (
              <div className="list-item" key={run.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>Run {run.id} · {run.status}</div>
                  <div className="meta">{run.fetched} fetched · {run.created} new · {run.updated} changed</div>
                </div>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{formatDate(run.started_at)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {recommended.data && <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{recommended.data.note}</p>}
    </div>
  );
}

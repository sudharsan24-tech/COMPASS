import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { api, ApiError } from "../services/api";

export function Card({ children, className = "", tight = false, style }: { children: ReactNode; className?: string; tight?: boolean; style?: CSSProperties }) {
  return <div className={`card${tight ? " tight" : ""}${className ? ` ${className}` : ""}`} style={style}>{children}</div>;
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value" style={accent ? { color: accent } : undefined}>{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "violet" | "mint" | "coral" | "sun" | "neutral" | "danger" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="progress" role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"}>
        <span style={{ width: `${clamped}%` }} />
      </div>
      {label && <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginTop: 4 }}>{label}</div>}
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ height = 80 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} />;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Something went wrong.";
  return <div className="callout warn" role="alert">{message}</div>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(16, 23, 51, 0.42)",
        display: "grid",
        placeItems: "center",
        padding: 20,
        zIndex: 80,
      }}
      onClick={onClose}
    >
      <div className="card" style={{ width: "min(720px, 100%)", maxHeight: "86vh", overflowY: "auto" }} onClick={(event) => event.stopPropagation()}>
        <div className="card-head">
          <h2>{title}</h2>
          <button className="btn btn-quiet" onClick={onClose} aria-label="Close dialog">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function useAsync<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loader()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause) => {
        if (active) setError(cause);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { data, error, loading, reload: () => setNonce((value) => value + 1), setData };
}

export function useApiGet<T>(path: string | null) {
  return useAsync<T>(() => (path ? api.get<T>(path) : Promise.reject(new Error("No path"))), [path]);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Not published";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not published";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export const STATUS_TONE: Record<string, "violet" | "mint" | "coral" | "sun" | "neutral" | "danger"> = {
  verified: "mint",
  demonstrated: "mint",
  assessed: "violet",
  self_reported: "sun",
  learning: "sun",
  exposed: "neutral",
  untracked: "neutral",
  missing: "coral",
  unknown: "neutral",
  partially_demonstrated: "sun",
  eligible: "mint",
  potential: "sun",
  not_eligible: "coral",
  completed: "mint",
  in_progress: "violet",
  recommended: "violet",
  blocked: "neutral",
  published: "mint",
  draft: "sun",
  closed: "neutral",
};

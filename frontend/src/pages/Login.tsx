import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorNote, Field } from "../components/ui";
import { useAuth } from "../stores/auth";

const DEMOS = [
  { label: "Student", email: "student@compass.demo" },
  { label: "Faculty", email: "faculty@compass.demo" },
  { label: "Placement", email: "placement@compass.demo" },
];

export default function Login() {
  const login = useAuth((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("student@compass.demo");
  const [password, setPassword] = useState("Compass@2026");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const expired = new URLSearchParams(location.search).get("expired");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      navigate(user.role === "faculty" ? "/faculty" : user.role === "placement" ? "/placement" : "/", { replace: true });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <section className="hero">
          <div className="eyebrow" style={{ color: "#FFD54A" }}>Team Forward Praxis</div>
          <h1>Your education has a destination.</h1>
          <p>
            COMPASS links the subject you are studying to the skills the industry verifies, the roles those skills
            unlock, and the opportunities open to you now.
          </p>
          <div className="row" style={{ marginTop: 22 }}>
            <span className="badge" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>Local AI</span>
            <span className="badge" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>Evidence based</span>
            <span className="badge" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>Live opportunities</span>
          </div>
        </section>

        <section className="card auth-card">
          <h2>Sign in</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>
            Use a demonstration account or your registered account.
          </p>
          {expired && <div className="callout warn" style={{ marginBottom: 12 }}>Your session expired. Sign in again.</div>}
          <form onSubmit={submit} className="stack">
            <Field label="Email" htmlFor="email">
              <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </Field>
            <Field label="Password" htmlFor="password">
              <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
            </Field>
            <ErrorNote error={error} />
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Signing in" : "Sign in"}
            </button>
          </form>
          <div style={{ marginTop: 18 }}>
            <div className="hint" style={{ marginBottom: 8 }}>Demo accounts, password Compass@2026</div>
            <div className="row">
              {DEMOS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setEmail(demo.email);
                    setPassword("Compass@2026");
                  }}
                >
                  {demo.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

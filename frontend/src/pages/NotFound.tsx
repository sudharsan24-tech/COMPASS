import { Link } from "react-router-dom";
import type { User } from "../types";

export default function NotFound({ user }: { user: User | null }) {
  const home = !user ? "/login" : user.role === "faculty" ? "/faculty" : user.role === "placement" ? "/placement" : "/";
  return (
    <div className="auth-wrap">
      <div className="card" style={{ width: "min(520px, 100%)", textAlign: "center" }}>
        <div className="eyebrow">Not found</div>
        <h1>This page does not exist</h1>
        <p className="lede">Check the address, or return to your workspace.</p>
        <Link to={home} className="btn btn-primary">Back to COMPASS</Link>
      </div>
    </div>
  );
}

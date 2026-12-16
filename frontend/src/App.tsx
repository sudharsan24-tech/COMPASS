import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Shell from "./components/Shell";
import { Skeleton } from "./components/ui";
import { useAuth } from "./stores/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Curriculum from "./pages/Curriculum";
import SubjectView from "./pages/SubjectView";
import ConceptView from "./pages/ConceptView";
import Tutor from "./pages/Tutor";
import Assess from "./pages/Assess";
import Skills from "./pages/Skills";
import Careers from "./pages/Careers";
import Gaps from "./pages/Gaps";
import RoadmapPage from "./pages/RoadmapPage";
import Opportunities from "./pages/Opportunities";
import OpportunityView from "./pages/OpportunityView";
import ResumePage from "./pages/ResumePage";
import InterviewPage from "./pages/InterviewPage";
import Analytics from "./pages/Analytics";
import Profile from "./pages/Profile";
import Faculty from "./pages/Faculty";
import FacultyCurriculum from "./pages/FacultyCurriculum";
import FacultyReviews from "./pages/FacultyReviews";
import Placement from "./pages/Placement";
import NewDrive from "./pages/NewDrive";
import NotFound from "./pages/NotFound";

const Studio = lazy(() => import("./studio/Studio"));

function Loading() {
  return (
    <div className="stack" style={{ padding: 24 }}>
      <Skeleton height={28} />
      <Skeleton height={120} />
      <Skeleton height={120} />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const location = useLocation();
  if (!user && !token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: string[]; children: ReactNode }) {
  const user = useAuth((state) => state.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={user.role === "faculty" ? "/faculty" : user.role === "placement" ? "/placement" : "/"} replace />;
  return <>{children}</>;
}

export default function App() {
  const hydrate = useAuth((state) => state.hydrate);
  const user = useAuth((state) => state.user);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route index element={<RequireRole roles={["student"]}><Dashboard /></RequireRole>} />
        <Route path="curriculum" element={<RequireRole roles={["student"]}><Curriculum /></RequireRole>} />
        <Route path="curriculum/:subjectId" element={<RequireRole roles={["student"]}><SubjectView /></RequireRole>} />
        <Route path="concepts/:conceptId" element={<RequireRole roles={["student"]}><ConceptView /></RequireRole>} />
        <Route path="tutor" element={<RequireRole roles={["student"]}><Tutor /></RequireRole>} />
        <Route path="assess" element={<RequireRole roles={["student"]}><Assess /></RequireRole>} />
        <Route path="skills" element={<RequireRole roles={["student"]}><Skills /></RequireRole>} />
        <Route path="careers" element={<RequireRole roles={["student"]}><Careers /></RequireRole>} />
        <Route path="gaps" element={<RequireRole roles={["student"]}><Gaps /></RequireRole>} />
        <Route path="roadmap" element={<RequireRole roles={["student"]}><RoadmapPage /></RequireRole>} />
        <Route path="opportunities" element={<RequireRole roles={["student"]}><Opportunities /></RequireRole>} />
        <Route path="opportunities/:opportunityId" element={<RequireRole roles={["student"]}><OpportunityView /></RequireRole>} />
        <Route path="resume" element={<RequireRole roles={["student"]}><ResumePage /></RequireRole>} />
        <Route path="interview" element={<RequireRole roles={["student"]}><InterviewPage /></RequireRole>} />
        <Route path="analytics" element={<RequireRole roles={["student"]}><Analytics /></RequireRole>} />
        <Route path="profile" element={<RequireRole roles={["student"]}><Profile /></RequireRole>} />
        <Route path="faculty" element={<RequireRole roles={["faculty"]}><Faculty /></RequireRole>} />
        <Route path="faculty/curriculum" element={<RequireRole roles={["faculty"]}><FacultyCurriculum /></RequireRole>} />
        <Route path="faculty/reviews" element={<RequireRole roles={["faculty"]}><FacultyReviews /></RequireRole>} />
        <Route path="placement" element={<RequireRole roles={["placement"]}><Placement /></RequireRole>} />
        <Route path="placement/new" element={<RequireRole roles={["placement"]}><NewDrive /></RequireRole>} />
      </Route>
      <Route
        path="/studio"
        element={
          <RequireAuth>
            <Suspense fallback={<Loading />}>
              <Studio />
            </Suspense>
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFound user={user} />} />
    </Routes>
  );
}

import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import ParticlePreloader from "./components/ParticlePreloader";
import { usePageTransition } from "./components/PageTransition";
import Shell from "./components/Shell";
import { Skeleton } from "./components/ui";
import { useAuth } from "./stores/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Curriculum from "./pages/Curriculum";
import SubjectView from "./pages/SubjectView";
import ConceptView from "./pages/ConceptView";
import Tutor from "./pages/Tutor";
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

/** Settle a boot task within a time limit so one slow service never blocks the preloader. */
function settleWithin(task: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, ms);
    task.then(finish, finish);
  });
}

/** Fonts are needed for the particle wordmark. A font failure is not fatal. */
async function waitForFonts(): Promise<void> {
  if (!("fonts" in document)) return;
  try {
    await Promise.all([
      document.fonts.load('700 420px "Geist"'),
      document.fonts.load('500 16px "Geist"'),
      document.fonts.load('700 16px "Geist Mono"'),
      document.fonts.load('italic 400 16px "Instrument Serif"'),
    ]);
    await document.fonts.ready;
  } catch {
    /* fall back to system fonts */
  }
}

function waitForWindowLoad(): Promise<void> {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener("load", () => resolve(), { once: true });
  });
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
  const [bootReady, setBootReady] = useState(false);
  const [revealApp, setRevealApp] = useState(false);
  const [preloaderDone, setPreloaderDone] = useState(false);
  const { markBootstrapped } = usePageTransition();
  const bootTimerRef = useRef<number | null>(null);

  // Boot tasks only: session restore, fonts, initial page load and the Studio
  // chunk when that is the requested destination. Internal navigation never
  // remounts this component, so the preloader runs once per full page load.
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      await Promise.all([
        settleWithin(hydrate(), 3500),
        settleWithin(waitForFonts(), 2400),
        settleWithin(waitForWindowLoad(), 2600),
      ]);
      if (cancelled) return;
      if (window.location.pathname.startsWith("/studio") && useAuth.getState().user) {
        await settleWithin(import("./studio/Studio"), 3200);
        if (cancelled) return;
      }
      setBootReady(true);
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, [hydrate]);

  // Safety net: never leave the overlay blocking the application.
  useEffect(() => {
    if (!bootReady || preloaderDone) return;
    const safeguard = window.setTimeout(() => {
      if (bootTimerRef.current !== null) {
        window.clearTimeout(bootTimerRef.current);
        bootTimerRef.current = null;
      }
      markBootstrapped();
      setRevealApp(true);
      setPreloaderDone(true);
    }, 8000);
    return () => window.clearTimeout(safeguard);
  }, [bootReady, preloaderDone, markBootstrapped]);

  useEffect(() => {
    return () => {
      if (bootTimerRef.current !== null) window.clearTimeout(bootTimerRef.current);
    };
  }, []);

  const handleReveal = () => {
    setRevealApp(true);
    // Let initial guard redirects settle under the preloader before user
    // navigation is routed through the curtain.
    if (bootTimerRef.current !== null) window.clearTimeout(bootTimerRef.current);
    bootTimerRef.current = window.setTimeout(() => {
      bootTimerRef.current = null;
      markBootstrapped();
    }, 180);
  };

  const handlePreloaderDone = () => {
    if (bootTimerRef.current !== null) {
      window.clearTimeout(bootTimerRef.current);
      bootTimerRef.current = null;
    }
    markBootstrapped();
    setPreloaderDone(true);
  };

  return (
    <>
      {revealApp && (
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
      )}
      {!preloaderDone && (
        <ParticlePreloader
          ready={bootReady}
          onReveal={handleReveal}
          onDone={handlePreloaderDone}
        />
      )}
    </>
  );
}

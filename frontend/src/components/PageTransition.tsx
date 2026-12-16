import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { NavigationType, Router, createPath, parsePath } from "react-router-dom";
import type { Navigator, To } from "react-router-dom";
import gsap from "gsap";

/**
 * Global right-to-left cinematic page transition.
 *
 * The provider replaces BrowserRouter with a small transition-aware router.
 * React Router's Link, NavLink, Navigate and useNavigate all continue to work
 * unchanged because they go through the Router's navigator:
 *
 *   idle -> covering -> navigating -> revealing -> idle
 *
 * The curtain is a full-viewport white panel containing the same COMPASS
 * wordmark used by the initial preloader. It starts at translateX(100%), covers
 * the viewport at 0%, the route is committed only while covered, and the same
 * curtain continues to translateX(-100%). It never reverses direction.
 *
 * The provider also handles browser back/forward, redirects that happen under
 * the curtain (authentication and role guards), rapid requests (serialized,
 * latest wins), reduced motion and error recovery.
 */

export type PageTransitionPhase = "idle" | "covering" | "navigating" | "revealing";

interface PageTransitionContextValue {
  phase: PageTransitionPhase;
  active: boolean;
  /** Called once the initial route (and its guard redirects) has settled. */
  markBootstrapped: () => void;
  /** Programmatic transition-aware navigation, equivalent to useNavigate for internal paths. */
  transitionTo: (to: To, options?: { replace?: boolean; state?: unknown }) => boolean;
}

const PageTransitionContext = createContext<PageTransitionContextValue | null>(null);

export function usePageTransition(): PageTransitionContextValue {
  const value = useContext(PageTransitionContext);
  if (!value) throw new Error("usePageTransition must be used inside PageTransitionProvider");
  return value;
}

interface RouteLocation {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
  key: string;
}

interface ResolvedTarget {
  href: string;
  pathname: string;
  search: string;
  hash: string;
}

interface HistoryStateShape {
  usr: unknown;
  key: string;
  idx: number;
}

interface TransitionJob {
  kind: "push" | "replace" | "pop";
  to?: To;
  state: unknown;
  resolved: ResolvedTarget;
  location?: RouteLocation;
}

interface PageTransitionDiagnostics {
  phase: PageTransitionPhase;
  active: boolean;
  bootstrapped: boolean;
  direction: "right-to-left";
  reducedMotion: boolean;
  transitions: number;
  from: string | null;
  to: string | null;
  startedAt: number | null;
  coveredAt: number | null;
  navigatedAt: number | null;
  revealStartedAt: number | null;
  finishedAt: number | null;
  coveredMs: number | null;
  totalMs: number | null;
  coveredAtNavigation: boolean;
  commitPath: string | null;
  hops: number;
  error: string | null;
}

declare global {
  interface Window {
    __COMPASS_PAGE_TRANSITION__?: PageTransitionDiagnostics;
  }
}

const COVER_SECONDS = 0.35;
const REVEAL_SECONDS = 0.35;
const COVERED_MIN_MS = 100;
const REDUCED_COVER_SECONDS = 0.12;
const REDUCED_REVEAL_SECONDS = 0.14;
const REDUCED_COVERED_MIN_MS = 40;
const STUDIO_READY_TIMEOUT_MS = 1500;
const COVERED_DEADLINE_MS = 5000;
const MAX_COVERED_HOPS = 5;

function pathKey(loc: { pathname: string; search: string; hash: string }): string {
  return `${loc.pathname}${loc.search}${loc.hash}`;
}

function makeKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

function readHistoryState(): HistoryStateShape {
  const raw = window.history.state as Partial<HistoryStateShape> | null;
  return {
    usr: raw && typeof raw === "object" && "usr" in raw ? raw.usr : null,
    key: raw && typeof raw === "object" && typeof raw.key === "string" ? raw.key : makeKey(),
    idx: raw && typeof raw === "object" && typeof raw.idx === "number" ? raw.idx : 0,
  };
}

function locationFromWindow(key?: string): RouteLocation {
  const hs = readHistoryState();
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    state: hs.usr,
    key: key ?? hs.key,
  };
}

function resolveTarget(to: To, from: RouteLocation): ResolvedTarget | null {
  const raw = typeof to === "string" ? to : createPath({ pathname: to.pathname, search: to.search, hash: to.hash });
  try {
    const base = `${window.location.origin}${from.pathname}${from.search}`;
    const url = new URL(raw, base);
    if (url.origin !== window.location.origin) return null;
    return {
      href: `${url.pathname}${url.search}${url.hash}`,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
    };
  } catch {
    return null;
  }
}

function makePopJob(loc: RouteLocation): TransitionJob {
  return {
    kind: "pop",
    state: loc.state,
    location: loc,
    resolved: {
      href: pathKey(loc),
      pathname: loc.pathname,
      search: loc.search,
      hash: loc.hash,
    },
  };
}

function jobTargetKey(job: TransitionJob): string {
  return job.kind === "pop" && job.location ? pathKey(job.location) : pathKey(job.resolved);
}

function curtainCoversViewport(curtain: HTMLElement): boolean {
  const rect = curtain.getBoundingClientRect();
  return (
    rect.left <= 1 &&
    rect.top <= 1 &&
    rect.right >= window.innerWidth - 1 &&
    rect.bottom >= window.innerHeight - 1
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
}

/** Wait for two animation frames (layout + paint) with a timeout for hidden tabs. */
function nextPaint(maxWaitMs = 120): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    let raf = 0;
    let timer = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      resolve();
    };
    timer = window.setTimeout(finish, maxWaitMs);
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(finish);
    });
  });
}

interface StudioWaiter {
  promise: Promise<void>;
  cancel: () => void;
}

function PageTransitionOverlay({
  rootRef,
  curtainRef,
  phase,
  active,
}: {
  rootRef: RefObject<HTMLDivElement>;
  curtainRef: RefObject<HTMLDivElement>;
  phase: PageTransitionPhase;
  active: boolean;
}) {
  return (
    <div
      ref={rootRef}
      className={`page-transition${active ? " is-active" : ""}`}
      data-phase={phase}
      data-active={active ? "true" : "false"}
      aria-hidden="true"
    >
      <div ref={curtainRef} className="page-transition__curtain">
        {/* Exact wordmark class reused from the initial preloader. */}
        <span className="compass-preloader__wordmark">COMPASS</span>
      </div>
    </div>
  );
}

export function PageTransitionProvider({ children }: { children: ReactNode }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const initialHistoryRef = useRef<HistoryStateShape | null>(null);
  if (initialHistoryRef.current === null) initialHistoryRef.current = readHistoryState();
  const initialHistory = initialHistoryRef.current;

  const [routerLocation, setRouterLocation] = useState<RouteLocation>(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    state: initialHistory.usr,
    key: initialHistory.key,
  }));
  const [navigationType, setNavigationType] = useState<NavigationType>(NavigationType.Pop);
  const [phase, setPhase] = useState<PageTransitionPhase>("idle");
  const [active, setActive] = useState(false);

  const phaseRef = useRef<PageTransitionPhase>("idle");
  const locationRef = useRef(routerLocation);
  locationRef.current = routerLocation;
  const idxRef = useRef(initialHistory.idx);
  const bootstrappedRef = useRef(false);
  const runningRef = useRef(false);
  const disposedRef = useRef(false);
  const activeJobRef = useRef<TransitionJob | null>(null);
  const pendingRef = useRef<TransitionJob | null>(null);
  const popDuringCoverRef = useRef<RouteLocation | null>(null);
  const coveredNextRef = useRef<{ job: TransitionJob; seq: number } | null>(null);
  const coveredSeqRef = useRef(0);
  const transitionCountRef = useRef(0);
  const diagRef = useRef<PageTransitionDiagnostics | null>(null);
  const controllerRef = useRef<{
    transitionTo: (to: To, options?: { replace?: boolean; state?: unknown }) => boolean;
    push: (to: To, state?: unknown) => void;
    replace: (to: To, state?: unknown) => void;
  } | null>(null);

  const markBootstrapped = useCallback(() => {
    bootstrappedRef.current = true;
    const diag = diagRef.current;
    if (diag) diag.bootstrapped = true;
  }, []);

  const transitionTo = useCallback(
    (to: To, options?: { replace?: boolean; state?: unknown }) =>
      controllerRef.current?.transitionTo(to, options) ?? false,
    [],
  );

  const navigatorRef = useRef<Navigator | null>(null);
  if (!navigatorRef.current) {
    navigatorRef.current = {
      createHref: (to) => resolveTarget(to, locationRef.current)?.href ?? "/",
      encodeLocation: (to) => {
        const raw = typeof to === "string" ? to : createPath({ pathname: to.pathname, search: to.search, hash: to.hash });
        const parsed = parsePath(raw);
        return { pathname: parsed.pathname ?? "", search: parsed.search ?? "", hash: parsed.hash ?? "" };
      },
      go: (delta) => window.history.go(delta),
      push: (to, state) => controllerRef.current?.push(to, state),
      replace: (to, state) => controllerRef.current?.replace(to, state),
    };
  }
  const navigator = navigatorRef.current;

  useEffect(() => {
    disposedRef.current = false;
    const diag: PageTransitionDiagnostics = {
      phase: "idle",
      active: false,
      bootstrapped: bootstrappedRef.current,
      direction: "right-to-left",
      reducedMotion: false,
      transitions: 0,
      from: null,
      to: null,
      startedAt: null,
      coveredAt: null,
      navigatedAt: null,
      revealStartedAt: null,
      finishedAt: null,
      coveredMs: null,
      totalMs: null,
      coveredAtNavigation: true,
      commitPath: null,
      hops: 0,
      error: null,
    };
    diagRef.current = diag;
    window.__COMPASS_PAGE_TRANSITION__ = diag;

    // Make sure the current history entry carries the index/key we read on popstate.
    const initialEntry = initialHistoryRef.current!;
    if (!window.history.state || typeof window.history.state.idx !== "number") {
      window.history.replaceState(initialEntry, "", window.location.href);
    }

    function updatePhase(next: PageTransitionPhase) {
      phaseRef.current = next;
      setPhase(next);
      if (diagRef.current) {
        diagRef.current.phase = next;
        diagRef.current.active = next !== "idle";
      }
    }

    function updateActive(next: boolean) {
      setActive(next);
      if (diagRef.current) diagRef.current.active = next;
      if (overlayRef.current) overlayRef.current.style.pointerEvents = next ? "auto" : "";
    }

    function setContentInert(on: boolean) {
      contentRef.current?.toggleAttribute("inert", on);
    }

    function tweenX(xPercent: number, durationSec: number, ease: string): Promise<void> {
      return new Promise((resolve) => {
        const curtain = curtainRef.current;
        if (!curtain) {
          resolve();
          return;
        }
        gsap.to(curtain, {
          xPercent,
          duration: durationSec,
          ease,
          force3D: true,
          overwrite: "auto",
          onComplete: resolve,
        });
      });
    }

    function createStudioWaiter(timeoutMs: number): StudioWaiter {
      let finish!: () => void;
      const onReady = () => finish();
      const promise = new Promise<void>((resolve) => {
        let done = false;
        finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          window.removeEventListener("compass:destination-ready", onReady);
          resolve();
        };
        const timer = window.setTimeout(finish, timeoutMs);
        window.addEventListener("compass:destination-ready", onReady);
      });
      return { promise, cancel: () => finish() };
    }

    /** Commit a job to browser history and React Router state. Called only while covered. */
    function applyJob(job: TransitionJob): RouteLocation {
      if (job.kind === "pop") {
        const hs = readHistoryState();
        idxRef.current = hs.idx;
        const loc = locationFromWindow(hs.key);
        setNavigationType(NavigationType.Pop);
        locationRef.current = loc;
        setRouterLocation(loc);
        return loc;
      }
      const target = job.resolved;
      const nextIdx = job.kind === "replace" ? idxRef.current : idxRef.current + 1;
      const key = makeKey();
      const hs: HistoryStateShape = { usr: job.state ?? null, key, idx: nextIdx };
      if (job.kind === "replace") window.history.replaceState(hs, "", target.href);
      else window.history.pushState(hs, "", target.href);
      idxRef.current = nextIdx;
      const loc: RouteLocation = {
        pathname: target.pathname,
        search: target.search,
        hash: target.hash,
        state: job.state ?? null,
        key,
      };
      setNavigationType(job.kind === "replace" ? NavigationType.Replace : NavigationType.Push);
      locationRef.current = loc;
      setRouterLocation(loc);
      return loc;
    }

    function takePendingJob(): TransitionJob | null {
      const job = pendingRef.current;
      pendingRef.current = null;
      if (!job) return null;
      return jobTargetKey(job) === pathKey(locationRef.current) ? null : job;
    }

    function takeCoveredNext(): { job: TransitionJob; seq: number } | null {
      const next = coveredNextRef.current;
      coveredNextRef.current = null;
      return next;
    }

    function requestJob(job: TransitionJob): boolean {
      if (disposedRef.current) return false;
      // Guard redirects during initial app reveal are applied immediately under the preloader.
      if (!bootstrappedRef.current) {
        activeJobRef.current = job;
        applyJob(job);
        return true;
      }
      const targetKey = jobTargetKey(job);
      if (phaseRef.current === "idle" || !runningRef.current) {
        if (targetKey === pathKey(locationRef.current)) return false;
        void runJob(job);
        return true;
      }
      if (phaseRef.current === "navigating") {
        // Redirects triggered by the destination render (auth/role guards) are
        // followed inside the same covered interval, before anything is revealed.
        const activeTarget = activeJobRef.current ? jobTargetKey(activeJobRef.current) : pathKey(locationRef.current);
        if (targetKey === activeTarget) return false;
        coveredNextRef.current = { job, seq: ++coveredSeqRef.current };
        return true;
      }
      if (phaseRef.current === "covering" && activeJobRef.current) {
        if (job.kind !== "pop" && targetKey === jobTargetKey(activeJobRef.current)) return false;
      }
      // Serialized policy: never stack curtains. Keep the latest queued request.
      pendingRef.current = job;
      return true;
    }

    function requestTransitionTo(to: To, options?: { replace?: boolean; state?: unknown }): boolean {
      const resolved = resolveTarget(to, locationRef.current);
      if (!resolved) return false;
      return requestJob({
        kind: options?.replace ? "replace" : "push",
        to,
        state: options?.state ?? null,
        resolved,
      });
    }

    async function runJob(initialJob: TransitionJob) {
      if (disposedRef.current) return;
      const curtain = curtainRef.current;
      if (!curtain) {
        const fallbackJob = initialJob.kind === "pop" ? makePopJob(locationFromWindow()) : initialJob;
        applyJob(fallbackJob);
        return;
      }
      let job = initialJob.kind === "pop" ? makePopJob(locationFromWindow()) : initialJob;
      runningRef.current = true;
      activeJobRef.current = job;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const coverSeconds = reduced ? REDUCED_COVER_SECONDS : COVER_SECONDS;
      const revealSeconds = reduced ? REDUCED_REVEAL_SECONDS : REVEAL_SECONDS;
      const minCoveredMs = reduced ? REDUCED_COVERED_MIN_MS : COVERED_MIN_MS;
      const startedAt = performance.now();
      const diag = diagRef.current;
      const fromPath = pathKey(locationRef.current);
      transitionCountRef.current += 1;
      if (diag) {
        Object.assign(diag, {
          phase: "covering",
          active: true,
          reducedMotion: reduced,
          transitions: transitionCountRef.current,
          from: fromPath,
          to: jobTargetKey(job),
          startedAt,
          coveredAt: null,
          navigatedAt: null,
          revealStartedAt: null,
          finishedAt: null,
          coveredMs: null,
          totalMs: null,
          coveredAtNavigation: true,
          commitPath: null,
          hops: 0,
          error: null,
        });
      }
      updateActive(true);
      setContentInert(true);
      gsap.killTweensOf(curtain);
      gsap.set(curtain, { xPercent: 100, force3D: true });
      updatePhase("covering");

      let completed = false;
      try {
        // Stage 1: curtain enters from the right, covering the current page.
        await tweenX(0, coverSeconds, reduced ? "power2.out" : "power3.inOut");
        if (disposedRef.current) return;
        const coveredAt = performance.now();
        if (diag) diag.coveredAt = coveredAt;

        // A browser back/forward during the cover wins over a pending push/replace.
        if (popDuringCoverRef.current) {
          job = makePopJob(popDuringCoverRef.current);
          popDuringCoverRef.current = null;
          coveredNextRef.current = null;
        }

        // Stage 2: route transition while the curtain is fully opaque.
        const deadline = performance.now() + COVERED_DEADLINE_MS;
        let hops = 0;
        while (hops < MAX_COVERED_HOPS) {
          hops += 1;
          activeJobRef.current = job;
          coveredNextRef.current = null;
          const targetBeforeCommit = jobTargetKey(job);
          const studioWaiter = targetBeforeCommit.startsWith("/studio") ? createStudioWaiter(STUDIO_READY_TIMEOUT_MS) : null;
          const commitAt = performance.now();
          if (!curtainCoversViewport(curtain) && diag) diag.coveredAtNavigation = false;
          const committed = applyJob(job);
          const committedKey = pathKey(committed);
          if (diag) {
            diag.navigatedAt = commitAt;
            diag.commitPath = committedKey;
            diag.hops = hops;
          }
          updatePhase("navigating");

          // React commit + layout + first paint of the destination, still hidden.
          await nextPaint(140);
          if (disposedRef.current) {
            studioWaiter?.cancel();
            return;
          }
          const remainingHold = minCoveredMs - (performance.now() - commitAt);
          if (remainingHold > 0) await sleep(remainingHold);
          if (disposedRef.current) {
            studioWaiter?.cancel();
            return;
          }

          // COMPASS Studio reports its first rendered scene frame; wait for it
          // (bounded) so the Studio canvas is not revealed half-built.
          if (studioWaiter && committed.pathname.startsWith("/studio")) {
            await Promise.race([studioWaiter.promise, sleep(Math.max(0, deadline - performance.now()))]);
          }
          studioWaiter?.cancel();
          if (disposedRef.current) return;
          await nextPaint(80);
          if (disposedRef.current) return;

          const next = takeCoveredNext();
          if (!next || performance.now() >= deadline) break;
          if (next.job.kind !== "pop" && jobTargetKey(next.job) === committedKey) break;
          if (next.job.kind === "pop" && pathKey(locationFromWindow()) === committedKey) break;
          job = next.job.kind === "pop" ? makePopJob(locationFromWindow()) : next.job;
        }
        coveredNextRef.current = null;

        const finalLoc = locationRef.current;
        if (diag) {
          diag.to = pathKey(finalLoc);
          diag.hops = hops;
          diag.coveredMs = performance.now() - coveredAt;
        }

        // Stage 3: the same curtain keeps moving left, revealing the destination.
        updatePhase("revealing");
        if (diag) diag.revealStartedAt = performance.now();
        await tweenX(-100, revealSeconds, reduced ? "power2.in" : "power3.inOut");
        if (disposedRef.current) return;
        completed = true;
        if (diag) {
          diag.finishedAt = performance.now();
          diag.totalMs = diag.finishedAt - startedAt;
        }
      } catch (error) {
        if (diag) {
          diag.error = error instanceof Error ? error.message : String(error);
          // Recovery: if the destination was never applied, apply it now; then
          // move the curtain away so the user can never be stuck behind it.
          try {
            if (job.kind !== "pop" && pathKey(locationRef.current) === fromPath) applyJob(job);
          } catch {
            /* ignore recovery navigation errors */
          }
          diag.finishedAt = performance.now();
          diag.totalMs = diag.finishedAt - startedAt;
        }
        try {
          const currentCurtain = curtainRef.current;
          if (currentCurtain) {
            gsap.killTweensOf(currentCurtain);
            gsap.set(currentCurtain, { xPercent: -100, force3D: true });
          }
        } catch {
          /* keep going to reach idle */
        }
      } finally {
        if (!disposedRef.current) {
          runningRef.current = false;
          activeJobRef.current = null;
          if (completed) {
            const next = takePendingJob();
            if (next) {
              // Chain the next curtain without dropping the overlay or accepting input.
              void runJob(next);
              return;
            }
          }
          pendingRef.current = null;
          setContentInert(false);
          const currentCurtain = curtainRef.current;
          if (currentCurtain) {
            gsap.killTweensOf(currentCurtain);
            gsap.set(currentCurtain, { xPercent: 100, force3D: true });
          }
          updatePhase("idle");
          updateActive(false);
        }
      }
    }

    const onPopState = () => {
      if (disposedRef.current) return;
      const loc = locationFromWindow();
      idxRef.current = readHistoryState().idx;
      const job = makePopJob(loc);
      if (!bootstrappedRef.current) {
        activeJobRef.current = job;
        applyJob(job);
        return;
      }
      if (phaseRef.current === "idle" || !runningRef.current) {
        if (pathKey(loc) === pathKey(locationRef.current)) return;
        void runJob(job);
        return;
      }
      if (phaseRef.current === "covering") {
        popDuringCoverRef.current = loc;
        coveredNextRef.current = null;
        return;
      }
      if (phaseRef.current === "navigating") {
        coveredNextRef.current = { job, seq: ++coveredSeqRef.current };
        return;
      }
      // Revealing: finish this reveal, then run a fresh curtain for the pop.
      pendingRef.current = job;
    };

    controllerRef.current = {
      transitionTo: requestTransitionTo,
      push: (to, state) => {
        requestTransitionTo(to, { state });
      },
      replace: (to, state) => {
        requestTransitionTo(to, { replace: true, state });
      },
    };
    window.addEventListener("popstate", onPopState);

    return () => {
      disposedRef.current = true;
      window.removeEventListener("popstate", onPopState);
      const currentCurtain = curtainRef.current;
      if (currentCurtain) gsap.killTweensOf(currentCurtain);
      controllerRef.current = null;
      diagRef.current = null;
    };
  }, []);

  // Block page scrolling while the curtain is active, and keep the app subtree
  // inert so keyboard/pointer input cannot reach half-covered pages.
  useEffect(() => {
    contentRef.current?.toggleAttribute("inert", active);
    if (!active) return;
    const prevent = (event: Event) => {
      if (event.type === "keydown") {
        const key = (event as KeyboardEvent).key;
        const target = event.target as HTMLElement | null;
        if (target && target.closest("input, textarea, select, [contenteditable='true']")) return;
        if ([" ", "PageDown", "PageUp", "Home", "End", "ArrowDown", "ArrowUp"].includes(key)) event.preventDefault();
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("wheel", prevent, { passive: false });
    window.addEventListener("touchmove", prevent, { passive: false });
    window.addEventListener("keydown", prevent);
    return () => {
      window.removeEventListener("wheel", prevent);
      window.removeEventListener("touchmove", prevent);
      window.removeEventListener("keydown", prevent);
    };
  }, [active]);

  const contextValue = useMemo<PageTransitionContextValue>(
    () => ({ phase, active, markBootstrapped, transitionTo }),
    [phase, active, markBootstrapped, transitionTo],
  );

  return (
    <Router location={routerLocation} navigationType={navigationType} navigator={navigator}>
      <PageTransitionContext.Provider value={contextValue}>
        <div ref={contentRef} className="page-transition-content">
          {children}
        </div>
        <PageTransitionOverlay rootRef={overlayRef} curtainRef={curtainRef} phase={phase} active={active} />
      </PageTransitionContext.Provider>
    </Router>
  );
}

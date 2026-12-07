"use client";

/* Landing page for signed-out visitors (ux.md §14, FR-042, AC-044). */
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Cover } from "@/components/cover";
import { useSession } from "@/lib/app-context";
import { avatarSrc } from "@/lib/avatars";
import { COVER_IDS, LANDING_PEOPLE, type LandingPerson } from "./people";
import "./landing.css";

const PAUSE_KEY = "landing-motion-paused";

function Face({ p, size }: { p: LandingPerson; size: number }) {
  const [failed, setFailed] = useState(false);
  const src = avatarSrc(p.avatar);
  return (
    <span className="landing-face" style={{ width: size, height: size }}>
      {src && !failed && <Image src={src} alt="" width={size} height={size} unoptimized onError={() => setFailed(true)} />}
    </span>
  );
}

/** Five columns, each its own list twice over so the loop has no seam. */
const COLUMNS = Array.from({ length: 5 }, (_, c) => {
  const list = LANDING_PEOPLE.map((_, i) => LANDING_PEOPLE[(i * 2 + c * 3) % LANDING_PEOPLE.length]).slice(0, 7);
  return [...list, ...list];
});

const reducedMotion = {
  subscribe: (cb: () => void) => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  },
  get: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};

/** Pause motion is kept for the visit (ux.md §14.4). */
const pauseListeners = new Set<() => void>();
const pauseStore = {
  subscribe: (cb: () => void) => { pauseListeners.add(cb); return () => { pauseListeners.delete(cb); }; },
  get: () => sessionStorage.getItem(PAUSE_KEY) === "1",
  set: (on: boolean) => { sessionStorage.setItem(PAUSE_KEY, on ? "1" : "0"); pauseListeners.forEach((cb) => cb()); },
};

export function Landing() {
  const { user } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/discover");
  }, [user, router]);

  const reduced = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.get, () => false);
  const paused = useSyncExternalStore(pauseStore.subscribe, pauseStore.get, () => false);
  const togglePause = () => pauseStore.set(!paused);
  const still = reduced || paused;

  return (
    <main id="main" className="landing" data-still={still || undefined}>
      <section className="landing-hero" aria-labelledby="landing-title">
        <nav className="landing-nav" aria-label="Peers & Circles">
          <span className="landing-brand"><i aria-hidden /> Peers &amp; Circles</span>
          <Link href="/login" className="landing-ghost">Sign in</Link>
        </nav>
        <div className="landing-wall" aria-hidden>
          {COLUMNS.map((list, c) => (
            <div key={c} className="landing-col" style={{ animationDuration: `${34 + c * 7}s` }}>
              {list.map((p, k) => (
                <div key={k} className="landing-tile">
                  <Face p={p} size={52} />
                  <div><b>{p.name}</b><span>{p.stage}</span></div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="landing-veil" />
        <div className="landing-centre">
          <p className="landing-eyebrow">Seasoned · New · Thinking of starting</p>
          <h1 id="landing-title" className="landing-h1">Your people are <em>already here.</em></h1>
          <p className="landing-lede">
            Founders in Hong Kong at every stage. Meet them one at a time, sit with a few in a circle, and show up to events worth your evening.
          </p>
          <Link href="/login" className="landing-cta">Step inside <span aria-hidden>→</span></Link>
        </div>
        <button type="button" className="landing-pause" aria-pressed={reduced || paused} onClick={togglePause} disabled={reduced}>
          {reduced ? "Motion off" : "Pause motion"}
        </button>
      </section>

      <Preview still={still} />

      <section className="landing-wrap landing-ways" aria-labelledby="ways-title">
        <h2 id="ways-title" className="sr-only">Three ways to meet</h2>
        <article className="landing-way">
          <div className="landing-cluster" aria-hidden>
            {LANDING_PEOPLE.slice(0, 5).map((p) => <Face key={p.name} p={p} size={64} />)}
          </div>
          <div className="landing-way-text"><span className="landing-chip">One at a time</span><h3>Meet one person at a time</h3><p>With a reason they might matter to you.</p></div>
        </article>
        <article className="landing-way">
          <div className="landing-way-art"><Cover id={COVER_IDS.table} name="Founders' Table" variant="poster" className="h-full w-full" /></div>
          <div className="landing-way-text"><span className="landing-chip">Circles</span><h3>Founders&apos; Table</h3><p>Same faces, meeting again and again.</p></div>
        </article>
        <article className="landing-way">
          <div className="landing-way-art"><Cover id={COVER_IDS.coffee} name="Founders' Coffee Morning" variant="poster" className="h-full w-full" /></div>
          <div className="landing-way-text"><span className="landing-chip">Events</span><h3>Founders&apos; Coffee Morning</h3><p>Every event is approved before it&apos;s listed.</p></div>
        </article>
      </section>

      <section className="landing-wrap landing-promises" aria-labelledby="terms-title">
        <h2 id="terms-title" className="landing-eyebrow">On your terms</h2>
        <div>
          <div><h3>Nothing is public by default</h3><p>You choose whether you&apos;re in the directory, and what people see.</p></div>
          <div><h3>Both people say yes</h3><p>A request becomes a connection only when it&apos;s accepted.</p></div>
          <div><h3>AI suggests, you decide</h3><p>Every suggestion says why, and you can ignore it.</p></div>
        </div>
      </section>

      <footer className="landing-foot">
        <Link href="/login" className="landing-cta">Step inside <span aria-hidden>→</span></Link>
        <p>A demo on synthetic people. For founders in Hong Kong.</p>
      </footer>
    </main>
  );
}

function Preview({ still }: { still: boolean }) {
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [message, setMessage] = useState("");
  const n = LANDING_PEOPLE.length;
  const top = LANDING_PEOPLE[i % n];
  const next = LANDING_PEOPLE[(i + 1) % n];

  const decide = (dir: "left" | "right") => {
    if (leaving) return;
    setMessage(dir === "right"
      ? `In the app, ${top.name} would see your request and you'd connect only if ${top.name} says yes. This preview sends nothing.`
      : `In the app, nothing is stored and ${top.name} is never told. This preview sends nothing.`);
    if (still) { setI(i + 1); return; }
    setLeaving(dir);
    setTimeout(() => { setI((k) => k + 1); setLeaving(null); }, 450);
  };

  return (
    <section className="landing-wrap landing-preview" aria-labelledby="preview-title">
      <div>
        <p className="landing-eyebrow">One at a time</p>
        <h2 id="preview-title" className="landing-h2">Like the apps you know. Without the games.</h2>
        <p className="landing-body">
          One person at a time, with the reason they might matter to you. Ask to connect, or pass quietly. You connect only when both of you say yes.
        </p>
      </div>
      <div>
        <div className="landing-stack">
          <Card p={next} className="is-back" hidden />
          <Card key={i} p={top} className={leaving ? `is-${leaving}` : ""} />
        </div>
        <div className="landing-choices">
          <button type="button" onClick={() => decide("left")}>Not now</button>
          <button type="button" className="is-primary" onClick={() => decide("right")}>Ask to connect</button>
        </div>
        <p className="landing-message" role="status">{message}</p>
      </div>
    </section>
  );
}

function Card({ p, className, hidden }: { p: LandingPerson; className: string; hidden?: boolean }) {
  return (
    <div className={`landing-card ${className}`} aria-hidden={hidden || undefined}>
      <Face p={p} size={120} />
      <div className="landing-card-head">
        <h3>{p.name}</h3>
        <span className="landing-chip">{p.stage}</span>
      </div>
      <p className="landing-card-line">{p.summary}</p>
      <p className="landing-why">Why: into {p.interests}.</p>
    </div>
  );
}

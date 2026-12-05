import { useCallback, useEffect, useRef, useState } from "react";

// The intro film: a sunset at sea, full screen, before the home page.
//
// Browsers only let a page play sound after the visitor clicks or taps, so:
//  1. try to play with sound straight away (allowed for some returning visitors);
//  2. if that is refused, play it muted behind an "Enter with sound" button,
//     whose click restarts it from the start with sound;
//  3. at the end, on Skip or on Escape, fade out into the site.
// Shown once per browser session, and not when a link lands on a section (/#contact).

const KEY = "yamIntroSeen";
const FADE_MS = 900;

const seen = () => {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

const IntroVideo = () => {
  const [show] = useState(() => typeof window !== "undefined" && !seen() && !window.location.hash);
  const [gate, setGate] = useState(false); // the "Enter with sound" button
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const enter = useRef<HTMLButtonElement>(null);

  const finish = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* private mode: the intro simply shows again next time */
    }
    const v = video.current;
    if (v) {
      // Fade the sound out with the picture.
      const t = window.setInterval(() => {
        v.volume = Math.max(0, v.volume - 0.1);
        if (v.volume === 0) window.clearInterval(t);
      }, FADE_MS / 10);
    }
    window.setTimeout(() => {
      v?.pause();
      setGone(true);
    }, FADE_MS);
  }, [leaving]);

  const playWithSound = useCallback(() => {
    const v = video.current;
    if (!v) return Promise.reject(new Error("no video"));
    v.loop = false;
    v.muted = false;
    v.volume = 1;
    v.currentTime = 0;
    return v.play();
  }, []);

  // Start: sound if the browser allows it, otherwise the muted preview and the button.
  useEffect(() => {
    if (!show) return;
    const v = video.current;
    if (!v) return;
    const small = Math.min(window.screen.width, window.screen.height) <= 900;
    v.src = small ? "/media/yam-intro-720.mp4" : "/media/yam-intro-1080.mp4";
    playWithSound().catch(() => {
      setGate(true);
      v.muted = true;
      v.loop = true;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) v.play().catch(() => undefined);
    });
  }, [show, playWithSound]);

  // Hold the page still underneath while the intro is up.
  useEffect(() => {
    if (!show || gone) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [show, gone, finish]);

  useEffect(() => {
    if (gate) enter.current?.focus();
  }, [gate]);

  if (!show || gone) return null;

  const button =
    "rounded-[2px] border border-white/70 bg-[hsl(216_45%_9%/0.35)] text-white backdrop-blur-sm transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

  return (
    <div
      role="dialog"
      aria-label="Introduction film"
      className="fixed inset-0 z-[100] grid place-items-center bg-[hsl(216_45%_9%)] transition-opacity ease-out motion-reduce:transition-none"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${FADE_MS}ms`, pointerEvents: leaving ? "none" : "auto" }}
    >
      <video
        ref={video}
        className="absolute inset-0 h-full w-full object-cover"
        poster="/media/yam-intro-poster.jpg"
        playsInline
        preload="auto"
        onEnded={finish}
        onError={finish}
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[hsl(216_45%_9%/0.35)] transition-opacity duration-500"
        style={{ opacity: gate ? 1 : 0 }}
      />
      {gate && (
        <button
          ref={enter}
          type="button"
          onClick={() => {
            setGate(false);
            playWithSound().catch(finish); // never keep a visitor out of the site
          }}
          className={`${button} relative px-7 py-3.5 text-[15px] font-medium tracking-wide`}
        >
          Enter with sound
        </button>
      )}
      <button type="button" onClick={finish} className={`${button} absolute bottom-6 right-6 px-4 py-2 text-[13px]`}>
        Skip
      </button>
    </div>
  );
};

export default IntroVideo;

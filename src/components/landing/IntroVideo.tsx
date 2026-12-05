import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

// The intro film: a sunset at sea, full screen, before the home page, with
// the YAM lockup in the sky above the sun.
//
// Sound: browsers only allow it after a click or tap, so we try to play with
// sound at once (allowed for some returning visitors) and otherwise run the
// film muted behind "Enter with sound", whose click restarts it with sound.
// Skip, Escape or the end of the film fade into the site. Shown once per
// browser session, and not when a link lands on a section (/#contact).
//
// The logo never covers the sun. The sun was tracked frame by frame through
// the whole clip (the camera is on a moving boat, so it wanders): as a share
// of the frame its disc never rises above SUN.top nor drops below SUN.bottom,
// and stays between SUN.left and SUN.right. For the window's size we work out
// where object-fit: cover puts those lines on screen, and the logo is sized
// and placed in the sky above them (or, in a short wide window, beside the
// sun on the right). On a phone the crop is centred on the sun.

const KEY = "yamIntroSeen";
const FADE_MS = 900;
const VIDEO_AR = 16 / 9;
// Sun disc, measured over all 390 frames, as fractions of the video frame,
// with a little room for the glow.
const SUN = { top: 0.315, bottom: 0.735, left: 0.32, right: 0.51, cx: 0.41 };
// The lockup (mark + YAM) is 485 × 200; the line under it adds 50.
const LOCKUP_AR = 485 / 200;
const BLOCK_H = 250 / 200;

interface Layout {
  objectX: number; // object-position x, %
  logoTop: number; // px
  logoH: number; // height of the lockup alone, px
  logoLeft: number | null; // px, or null for centred
  btnTop: number; // px
  btnLeft: number | null; // px, or null for centred
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function layoutFor(vw: number, vh: number): Layout {
  // object-fit: cover
  const wide = vw / vh > VIDEO_AR;
  const dW = wide ? vw : vh * VIDEO_AR;
  const dH = wide ? vw / VIDEO_AR : vh;
  const overX = dW - vw;
  // Where the sides are cropped (phones), centre the crop on the sun.
  const px = overX > 0 ? clamp((SUN.cx * dW - vw / 2) / overX, 0, 1) : 0.5;
  const offX = px * overX;
  const offY = (dH - vh) / 2;
  const sunTop = SUN.top * dH - offY;
  const sunBottom = SUN.bottom * dH - offY;
  const sunLeft = SUN.left * dW - offX;
  const sunRight = SUN.right * dW - offX;

  // The buttons sit on the water, below the sun; if a very short window leaves
  // no room under it, the Enter button moves right, where the sun never goes.
  const btnH = 50;
  const btnW = 220;
  const btnTop = vh - Math.max(56, vh * 0.09) - btnH;
  const centredL = (vw - btnW) / 2;
  const hitsSun = btnTop < sunBottom + 16 && centredL < sunRight + 16 && centredL + btnW > sunLeft - 16;
  const btnLeft = hitsSun ? clamp(Math.max(sunRight + 32, vw * 0.62), 16, vw - btnW - 16) : null;

  // The logo, first choice: centred in the sky above the sun, on the same
  // axis, clear of it by a gap and never wider than 84% of the screen.
  const pad = Math.max(24, vh * 0.05);
  const gap = Math.max(28, vh * 0.045);
  const zone = Math.max(0, sunTop - gap - pad);
  const topH = Math.min((zone * 0.86) / BLOCK_H, 160, (vw * 0.84) / LOCKUP_AR);
  if (topH >= 84) {
    // Optical centre: a little above the middle of the free sky.
    const logoTop = pad + (zone - topH * BLOCK_H) * 0.42;
    return { objectX: px * 100, logoTop, logoH: topH, logoLeft: null, btnTop, btnLeft };
  }

  // Second choice, for short wide windows where the sky above the sun is thin:
  // the right third, beside the sun (it never goes right of SUN.right).
  const sideL = sunRight + gap;
  const sideW = vw - pad - sideL;
  const sideBottom = btnTop - gap;
  const sideH = Math.min((sideW * 0.86) / LOCKUP_AR, ((sideBottom - pad) * 0.8) / BLOCK_H, 160);
  if (sideH > topH) {
    const logoTop = pad + (sideBottom - pad - sideH * BLOCK_H) * 0.42;
    const logoLeft = sideL + (sideW - sideH * LOCKUP_AR) / 2;
    // If the Enter button had to leave the centre, put it under the logo, on its axis.
    const underLogo = btnLeft === null ? null : clamp(logoLeft + (sideH * LOCKUP_AR - btnW) / 2, sunRight + 16, vw - btnW - 16);
    return { objectX: px * 100, logoTop, logoH: sideH, logoLeft, btnTop, btnLeft: underLogo };
  }
  const logoTop = pad + (zone - topH * BLOCK_H) * 0.42;
  return { objectX: px * 100, logoTop, logoH: topH, logoLeft: null, btnTop, btnLeft };
}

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
  const [lay, setLay] = useState<Layout | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const enter = useRef<HTMLButtonElement>(null);
  const leavingRef = useRef(false);

  const finish = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* private mode: the intro simply shows again next time */
    }
    const v = video.current;
    if (v) {
      // The sound fades with the picture.
      const t = window.setInterval(() => {
        v.volume = Math.max(0, v.volume - 0.1);
        if (v.volume === 0) window.clearInterval(t);
      }, FADE_MS / 10);
    }
    window.setTimeout(() => {
      v?.pause();
      setGone(true);
    }, FADE_MS);
  }, []);

  const playWithSound = useCallback(() => {
    const v = video.current;
    if (!v) return Promise.reject(new Error("no video"));
    v.loop = false;
    v.muted = false;
    v.volume = 1;
    v.currentTime = 0;
    return v.play();
  }, []);

  // Size and place everything for this window, and again on resize or rotation.
  useLayoutEffect(() => {
    if (!show) return;
    const update = () => setLay(layoutFor(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, [show]);

  // Start: sound if the browser allows it, otherwise the muted film and the button.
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
    "rounded-[2px] border border-white/70 bg-[hsl(216_45%_9%/0.3)] text-white backdrop-blur-sm transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

  return (
    <div
      role="dialog"
      aria-label="YAM, Yacht Architectural Management: introduction film"
      className="yam-intro fixed inset-0 z-[100] overflow-hidden bg-[hsl(216_45%_9%)] transition-opacity ease-out motion-reduce:transition-none"
      style={{ opacity: leaving ? 0 : 1, transitionDuration: `${FADE_MS}ms`, pointerEvents: leaving ? "none" : "auto" }}
    >
      <video
        ref={video}
        className="yam-intro-film absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: `${lay?.objectX ?? 50}% 50%` }}
        poster="/media/yam-intro-poster.jpg"
        playsInline
        preload="auto"
        onTimeUpdate={(e) => {
          // End on the picture: start the fade just before the last frame, not after it.
          const v = e.currentTarget;
          if (!v.loop && v.duration && v.currentTime >= v.duration - FADE_MS / 1000) finish();
        }}
        onEnded={finish}
        onError={finish}
      />

      {/* A light navy veil over the upper sky, so the white lockup reads on the
          brightest part of the sunset; heavier while waiting for the click. */}
      <div
        aria-hidden
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          background:
            "linear-gradient(to bottom, hsl(216 45% 9% / 0.42) 0%, hsl(216 45% 9% / 0.12) 38%, transparent 55%)",
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[hsl(216_45%_9%/0.22)] transition-opacity duration-700"
        style={{ opacity: gate ? 1 : 0 }}
      />

      {lay && lay.logoH >= 34 && (
        <svg
          className="yam-intro-logo absolute"
          style={{
            top: lay.logoTop,
            left: lay.logoLeft ?? `calc(50% - ${(lay.logoH * LOCKUP_AR) / 2}px)`,
            height: lay.logoH * BLOCK_H,
            width: lay.logoH * LOCKUP_AR,
          }}
          viewBox="0 0 485 250"
          role="img"
          aria-label="YAM, Yacht Architectural Management"
        >
          <g className="yam-intro-mark">
            <image href="/brand/lockup-yam-paper.svg" width="485" height="200" />
          </g>
          <g className="yam-intro-line">
            <text
              x="0"
              y="242"
              textLength="485"
              lengthAdjust="spacing"
              fill="#FAF8F5"
              fillOpacity="0.92"
              style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 19.5, fontWeight: 500 }}
            >
              YACHT ARCHITECTURAL MANAGEMENT
            </text>
          </g>
        </svg>
      )}

      {gate && lay && (
        <button
          ref={enter}
          type="button"
          onClick={() => {
            setGate(false);
            playWithSound().catch(finish); // never keep a visitor out of the site
          }}
          className={`${button} yam-intro-ctrl absolute h-[50px] w-[220px] text-[15px] font-medium tracking-wide`}
          style={lay.btnLeft === null ? { top: lay.btnTop, left: "50%", marginLeft: -110 } : { top: lay.btnTop, left: lay.btnLeft }}
        >
          Enter with sound
        </button>
      )}
      <button
        type="button"
        onClick={finish}
        className={`${button} yam-intro-ctrl absolute bottom-5 right-5 px-4 py-2 text-[13px] sm:bottom-6 sm:right-6`}
      >
        Skip
      </button>
    </div>
  );
};

export default IntroVideo;

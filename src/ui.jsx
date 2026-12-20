import React, { useEffect, useRef, useState } from "react";
import {
  LazyMotion,
  MotionConfig,
  domMax,
  m,
  AnimatePresence,
} from "motion/react";
import { phone, snowDefault } from "./phone";
import { Layers, Sun, Moon, Settings2 } from "lucide-react";

export const spring = {
  type: "spring",
  stiffness: 400,
  damping: 32,
  mass: 0.7,
};

export const softSpring = {
  type: "spring",
  stiffness: 260,
  damping: 28,
  mass: 0.9,
};

export function initTheme() {
  try {
    const saved = localStorage.getItem("wltheme");
    const theme = saved === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#eff4ff");
    return theme;
  } catch {
    return "light";
  }
}

export function useTheme() {
  useEffect(() => {
    const sync = ({ detail }) => {
      if (detail.key === "wltheme") setTheme(detail.value);
    };
    window.addEventListener("wl-preference", sync);
    return () => window.removeEventListener("wl-preference", sync);
  }, []);
  const [theme, setTheme] = useState(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark"
      ? "dark"
      : "light",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("wltheme", theme);
    } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#000000" : "#eff4ff");
  }, [theme]);
  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));
  return { theme, toggle };
}

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <>
    <button
      type="button"
      className="wl-icon-btn"
      onClick={toggle}
      aria-label={dark ? "Switch to light winter theme" : "Switch to dark winter theme"}
      title={dark ? "Light theme" : "Dark theme"}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
    <button type="button" className="wl-icon-btn" aria-label="Settings and about"
      onClick={() => window.dispatchEvent(new Event("wl-settings"))}>
      <Settings2 size={17} />
    </button>
    </>
  );
}

/**
 * Lightweight HTML5 canvas snowfall:
 * 78 soft flakes (2–6px), slow vertical drift, subtle horizontal sway,
 * varying opacities for depth. Never blocks clicks; respects prefers-reduced-motion.
 */
export function Snowfall({ count = 78 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;

    const dpr = phone ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const makeFlake = (randomY = true) => {
      const radius = 1 + Math.random() * 2; // 2–6px diameter
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10 - Math.random() * 40,
        r: radius,
        speedY: 0.22 + (radius - 1) * 0.22 + Math.random() * 0.2,
        swayAmp: 0.25 + Math.random() * 0.55,
        swayFreq: 0.004 + Math.random() * 0.007,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.28 + Math.random() * 0.5,
      };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const flakes = Array.from({ length: count }, () => makeFlake(true));

    let tick = 0;
    let last = 0;
    const draw = (now) => {
      if (phone && now - last < 50) {
        raf = window.requestAnimationFrame(draw);
        return;
      }
      last = now;
      tick += 1;
      const isDark = document.documentElement.dataset.theme === "dark";
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.speedY;
        f.x += Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp;

        if (f.y > height + 10) {
          Object.assign(f, makeFlake(false));
        } else if (f.x < -12) {
          f.x = width + 10;
        } else if (f.x > width + 12) {
          f.x = -10;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        if (isDark) {
          ctx.fillStyle = `rgba(232, 236, 236, ${(f.alpha * 0.65).toFixed(2)})`;
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, f.alpha + 0.15).toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(170, 188, 194, ${(f.alpha * 0.42).toFixed(2)})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }

      raf = window.requestAnimationFrame(draw);
    };

    const onResize = () => resize();
    const onMotionChange = () => {
      if (mq.matches) {
        window.cancelAnimationFrame(raf);
        ctx.clearRect(0, 0, width, height);
      } else {
        raf = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener("resize", onResize, { passive: true });
    mq?.addEventListener?.("change", onMotionChange);
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      mq?.removeEventListener?.("change", onMotionChange);
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      className="wl-snow-canvas"
      aria-hidden="true"
    />
  );
}

export function SnowDrift() {
  return (
    <svg
      className="wl-drift"
      viewBox="0 0 1200 18"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M0 0 H1200 V6 Q1040 18 890 8 T590 12 T270 6 T0 11 Z"
        opacity="0.55"
      />
    </svg>
  );
}

export function PineDivider() {
  return (
    <div className="wl-pine-divider" aria-hidden="true">
      <svg viewBox="0 0 60 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 19 L12 16 M8 16 L12 10 L16 16 Z M9.5 11.5 L12 7 L14.5 11.5" />
        <path d="M30 21 L30 16.5 M24 16.5 L30 7.5 L36 16.5 Z M26 11.5 L30 4.5 L34 11.5" />
        <path d="M48 19 L48 16 M44 16 L48 10 L52 16 Z M45.5 11.5 L48 7 L50.5 11.5" />
      </svg>
    </div>
  );
}

/**
 * Hidden SVG optical lens filter powering progressive Liquid Glass refraction
 * on the floating top & mobile bottom capsule docks.
 */
function LiquidLensFilter() {
  return (
    <svg
      className="wl-liquid-defs"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id="wl-liquid-lens"
          x="-12%"
          y="-12%"
          width="124%"
          height="124%"
          filterUnits="objectBoundingBox"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.018"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2.4" result="smoothNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothNoise"
            scale="16"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

export function MotionRoot({ children }) {
  const [snow, setSnow] = useState(snowDefault);
  useEffect(() => {
    initTheme();
    const root = document.documentElement;
    const syncBars = () => {
      window.WarmLinkPhone?.postMessage(root.dataset.theme === "dark" ? "dark" : "light");
      setSnow(snowDefault());
    };
    const observer = new MutationObserver(syncBars);
    syncBars();
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    const sync = ({ detail }) => {
      if (detail.key === "wl-snow") setSnow(detail.value === "on");
    };
    window.addEventListener("wl-preference", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("wl-preference", sync);
    };
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax}>
        {!phone && <LiquidLensFilter />}
        {snow && <Snowfall count={phone ? 20 : 78} />}
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}

export function GlassBar({
  onBrand,
  brandHref,
  brandLabel = "WarmLink",
  items = [],
  activeKey,
  onSelect,
  navId = "main-nav",
  right,
  showMobileDock = false,
}) {
  const brandInner = (
    <>
      <span className="wl-brand-mark">
        <Layers size={18} strokeWidth={2} />
      </span>
      <span>{brandLabel}</span>
    </>
  );

  const renderItem = (item, layoutSuffix) => {
    const I = item.icon;
    const isActive = activeKey === item.key;
    const content = (
      <>
        {isActive && (
          <m.span
            layoutId={`${navId}-${layoutSuffix}`}
            className="wl-nav-pill"
            transition={spring}
          />
        )}
        {I && <I size={16} strokeWidth={1.9} />}
        <span className="wl-nav-label">{item.label}</span>
      </>
    );
    if (item.href) {
      return (
        <a
          key={item.key}
          href={item.href}
          className={`wl-nav-item${isActive ? " active" : ""}`}
          aria-current={isActive ? "page" : undefined}
        >
          {content}
        </a>
      );
    }
    return (
      <button
        key={item.key}
        type="button"
        className={`wl-nav-item${isActive ? " active" : ""}`}
        aria-current={isActive ? "page" : undefined}
        onClick={() => onSelect?.(item.key)}
      >
        {content}
      </button>
    );
  };

  return (
    <>
      <header className="wl-header-wrap">
        <div className="wl-header">
          {brandHref ? (
            <a className="wl-brand" href={brandHref}>
              {brandInner}
            </a>
          ) : (
            <button type="button" className="wl-brand" onClick={onBrand}>
              {brandInner}
            </button>
          )}
          {items.length > 0 && (
            <nav className="wl-nav" aria-label="Primary navigation">
              {items.map((item) => renderItem(item, "desktop"))}
            </nav>
          )}
          <div className="wl-header-right">
            <ThemeToggle />
            {right}
          </div>
        </div>
      </header>
      <SnowDrift />
      {showMobileDock && items.length > 0 && (
        <nav className="wl-mobile-nav" aria-label="Mobile navigation">
          {items.map((item) => renderItem(item, "mobile"))}
        </nav>
      )}
    </>
  );
}

export function ModeStrip({ modes, active }) {
  return (
    <div className="wl-mode-strip" data-count={modes.length} role="navigation" aria-label="Workspace mode">
      {modes.map((mode) => {
        const I = mode.icon;
        const isActive = active === mode.key;
        return (
          <a
            key={mode.key}
            href={mode.href}
            onClick={(e) => {
              if (mode.onClick) {
                e.preventDefault();
                mode.onClick();
              }
            }}
            className={`wl-mode-chip${isActive ? " is-active" : ""}`}
            aria-current={isActive ? "page" : undefined}
          >
            {isActive && (
              <m.span
                layoutId={phone ? undefined : "wl-mode-pill"}
                className="wl-nav-pill"
                transition={spring}
              />
            )}
            {I && <I size={15} />}
            <span>{mode.label}</span>
          </a>
        );
      })}
    </div>
  );
}

export function JourneyRail({ steps, currentIndex }) {
  return (
    <div
      className="wl-journey"
      style={{ "--steps": steps.length }}
      aria-label="Progress"
    >
      {steps.map((label, i) => {
        const state =
          i < currentIndex ? "done" : i === currentIndex ? "active" : "todo";
        const scale = state === "done" ? 1 : state === "active" ? 0.65 : 0;
        return (
          <div key={label} className="wl-journey-step" data-state={state}>
            <div className="wl-journey-track">
              <m.div
                className="wl-journey-fill"
                initial={false}
                animate={{ scaleX: scale }}
                transition={softSpring}
              />
            </div>
            <div className="wl-journey-meta">
              <span className="wl-journey-dot" />
              <span>{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MotionStage({ idKey, children, className }) {
  if (phone) return <div key={idKey} className={className}>{children}</div>;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={idKey}
        className={className}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}

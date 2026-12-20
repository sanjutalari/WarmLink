import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  Check,
  Cloud,
  Download,
  Info,
  Layers,
  MapPin,
  Moon,
  Play,
  QrCode,
  Settings2,
  Snowflake,
  Users,
  X,
} from "lucide-react";
import { GlassBar } from "./ui.jsx";
import { account, demo, label } from "./Login.jsx";
import Push from "./Push.jsx";
import { phone, appVersion, releases, snowDefault } from "./phone";
import "./companion.css";

let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  window.dispatchEvent(new Event("wl-install"));
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  window.dispatchEvent(new Event("wl-install"));
});
if (isSecureContext && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
const repo = "https://github.com/sanjutalari/WarmLink";

export function Preferences() {
  const ref = useRef(null);
  const installTitle = useRef(null);
  const [show, open] = useState(false);
  const [dark, setDark] = useState(false);
  const [snow, setSnow] = useState(snowDefault);
  const [canInstall, install] = useState(!!installPrompt);
  const [message, note] = useState("");
  const [online, update] = useState(navigator.onLine);
  useEffect(() => {
    const sync = () => update(navigator.onLine);
    const prompt = () => install(!!installPrompt);
    const reveal = () => {
      setSnow(snowDefault());
      setDark(document.documentElement.dataset.theme === "dark");
      open(true);
      if (!ref.current.open) ref.current.showModal();
      ref.current.scrollTop = 0;
    };
    const installation = () => {
      if (location.hash !== "#install") return;
      reveal();
    };
    installation();
    window.addEventListener("hashchange", installation);
    window.addEventListener("wl-settings", reveal);
    window.addEventListener("wl-install", prompt);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("wl-settings", reveal);
      window.removeEventListener("hashchange", installation);
      window.removeEventListener("wl-install", prompt);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    if (show && location.hash === "#install") {
      installTitle.current?.focus({ preventScroll: true });
      installTitle.current?.scrollIntoView({ block: "start" });
    }
  }, [show]);
  const approved = !demo && account?.status === "approved";
  const installed =
    !!window.WarmLinkPhone ||
    window.matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone;
  function change(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      note("Storage is unavailable. Preferences may reset.");
    }
    window.dispatchEvent(
      new CustomEvent("wl-preference", { detail: { key, value } }),
    );
  }
  async function add() {
    if (!installPrompt) return;
    try {
      const prompt = installPrompt;
      await prompt.prompt();
      const result = await prompt.userChoice;
      note(
        result.outcome === "accepted"
          ? "Installation requested."
          : "You can install later from your browser menu.",
      );
    } catch {
      note("Use Install app in your browser menu.");
    }
    installPrompt = null;
    install(false);
  }
  return (
    <dialog
      className="companion"
      ref={ref}
      aria-labelledby="prefs-title"
      onClose={() => {
        open(false);
        if (location.hash === "#install")
          history.replaceState(history.state, "", location.pathname + location.search);
      }}
    >
      {show && (
        <>
          <div className="prefs-head">
            <Settings2 size={21} />
            <h2 id="prefs-title">Settings & about</h2>
            <button
              aria-label="Close settings"
              className="wl-icon-btn"
              onClick={() => ref.current.close()}
            >
              <X size={19} />
            </button>
          </div>
          <div className="prefs-body">
            <div className="app-sign">
              <span className="wl-brand-mark"><Layers size={20} /></span>
              <div>
                <strong>WarmLink</strong>
                <p>
                  {demo
                    ? "Sample workspace"
                    : approved
                      ? account.owner
                        ? "Owner"
                        : label(account.role)
                      : "Team sign-in"}{" "}
                  · {online ? "Online" : "Offline"}
                </p>
              </div>
            </div>
            {phone && (
              <div className="phone-tools">
                <button onClick={() => window.WarmLinkPhone.postMessage("alerts")}>
                  <Bell size={17} />Android alerts
                </button>
                {appVersion && <button onClick={() => window.WarmLinkPhone.postMessage("menu")}>App menu</button>}
                {appVersion ? (
                  <button className="primary" onClick={() => window.WarmLinkPhone.postMessage("update")}>
                    <Download size={17} />Check for updates
                  </button>
                ) : (
                  <a href={releases} rel="noreferrer">Get the new APK on GitHub</a>
                )}
                <small>Android · {appVersion || "Legacy build"} · {appVersion ? "Updates require your approval." : "Install the signed APK over this version once to enable in-app updates."}</small>
              </div>
            )}
            <h3>Appearance</h3>
            <div className="prefs-group">
              <label>
                <Moon size={18} />
                Dark theme
                <input
                  type="checkbox"
                  role="switch"
                  checked={dark}
                  onChange={(e) => {
                    setDark(e.target.checked);
                    change("wltheme", e.target.checked ? "dark" : "light");
                    setSnow(snowDefault(e.target.checked));
                  }}
                />
              </label>
              <label>
                <Snowflake size={18} />
                Snow animation
                <input
                  type="checkbox"
                  role="switch"
                  checked={snow}
                  onChange={(e) => {
                    setSnow(e.target.checked);
                    change("wl-snow", e.target.checked ? "on" : "off");
                  }}
                />
              </label>
              <p>Your device’s reduced motion preference takes priority.</p>
            </div>
            <h3>
              <Bell size={17} /> Notifications
            </h3>
            {approved && !phone ? (
              <Push user={account} />
            ) : (
              <p>
                {phone ? "Open Android alerts above to run a test. Team alerts require an approved sign-in." :
                  "Sign in with an approved account to enable alerts. Sample rooms use on-screen alerts."}
              </p>
            )}
            <h3 tabIndex={-1} ref={installTitle} style={{ scrollMarginTop: 84 }}>
              <Download size={17} /> Get the app
            </h3>
            {installed ? (
              <p>Running as an installed app.</p>
            ) : canInstall ? (
              <button className="primary" onClick={add}>
                Install WarmLink
              </button>
            ) : null}
            <p role="status">{message}</p>
            {!phone && <div className="prefs-group">
              <strong>Windows</strong>
              <p>In Edge, open … → More tools → Apps → Install this site as an app.
                The old Windows installer was withdrawn. Keep it blocked.</p>
              <strong>Android</strong>
                <p>Install the signed APK. Sign in, open Alerts and enable team alerts.
                Allow notifications when Android asks.</p>
              <a href={releases} target="_blank" rel="noreferrer">
                Android update on GitHub <ArrowUpRight size={15} />
              </a>
              <p><strong>iPhone and iPad</strong><br />
                In Safari, tap Share → Add to Home Screen, then Add.</p>
            </div>}
            <h3>
              <Info size={17} /> About WarmLink
            </h3>
            <p>
              Winter relief · {phone ? "Android " + (appVersion || "legacy") : "Web app"}
              <br />
              Coordinate pickups, check changing shelter needs and record what
              each desk receives. Live records require a connection.
            </p>
            <p>
              Only start GPS when needed. Google directions share the selected
              locations with Google. Stop safely to review route changes. Never
              enter private data in a demo.
            </p>
            <div className="prefs-links">
              <a href="/demo#judges">Judge walkthrough</a>
              <a href={repo} target="_blank" rel="noreferrer">
                Source & help <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}

export function JudgeWalkthrough() {
  const points = [
    [
      Users,
      "Dispatch two loads",
      "As coordinator, send Maya with 40 and Dev with 60 to Park. Switch roles to collect both loads.",
    ],
    [
      MapPin,
      "Report a change",
      "At Shelters, record 40 from a partner. Ask the Guide why Maya can now cover Station. Accept while stopped.",
    ],
    [
      QrCode,
      "Check in and count",
      "Use each desk’s QR or six digits. Confirm 40 at Station and 60 at Park. A scan alone adds nothing to the total.",
    ],
    [
      Cloud,
      "Verify both receipts",
      "Return to Coordinator and tap Verify AWS activity. Match the saved DynamoDB count and room version to the screen.",
    ],
  ];
  return (
    <div className="showcase">
      <GlassBar
        brandHref="/"
        right={
          <a className="wl-mode-chip" href="/">
            Team sign-in
          </a>
        }
      />
      <main>
        <section className="judges-cover">
          <div>
            <small>JUDGE WALKTHROUGH · DELHI SIMULATION</small>
            <h1>Two vans. One change of plan.</h1>
            <p>
              A partner delivers 40 blankets to Park before Maya arrives. Station still needs 40. Can you redirect her in time?
            </p>
            <a className="judge-play" href="/demo#relay">
              <Play size={18} fill="currentColor" />
              Start the relay
            </a>
            <span>No login needed · Play solo or invite three people</span>
          </div>
          <div className="judge-math">
            <div>
              <Layers size={19} />
              Team blankets reaching a shelter
            </div>
            <span>If both vans stay on course</span>
            <strong>60 / 100</strong>
            <i />
            <span>If Maya takes the new route</span>
            <strong>100 / 100</strong>
            <i />
            <p>
              The partner’s 40 blankets are counted separately.
            </p>
          </div>
        </section>
        <h2>Run the shift</h2>
        <p>
          Open one room. Use Invite players to share it across devices. Allow
          about three minutes.
        </p>
        <div className="judge-steps">
          {points.map(([Icon, title, body], i) => (
            <article key={title}>
              <div>
                <Icon size={20} />
                <small>0{i + 1}</small>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
        <h2>Explore another view</h2>
        <div className="judge-links">
          {[
            ["/demo", "Three-shelter shift"],
            ["/demo#network", "Dispatch network"],
            ["/demo#admin", "Sample admin audit"],
            [repo, "GitHub & architecture"],
          ].map(([href, title]) => (
            <a key={href} href={href}>
              {title}
              <ArrowUpRight size={18} />
            </a>
          ))}
        </div>
        <p>
          <Check size={16} /> Practice data only. The admin preview uses a
          separate sample. The simulation measures blankets, not people served.
        </p>
      </main>
    </div>
  );
}

// The old 1.1 shell provides alerts only. Versioned shells can open the
// native updater without leaving the current workspace.
export const phone = !!globalThis.WarmLinkPhone;
export const appVersion = phone
  ? navigator.userAgent.match(/WarmLinkAndroid\/([\d.]+)/)?.[1]
  : null;
export const releases = "https://github.com/sanjutalari/WarmLink/releases/latest";
export const snowDefault = (dark = document.documentElement.dataset.theme === "dark") => {
  try {
    const value = localStorage.getItem("wl-snow");
    return value == null ? !phone && !dark : value === "on";
  } catch { return !phone && !dark; }
};

if (phone) document.documentElement.dataset.phone = "android";

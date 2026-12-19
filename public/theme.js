// Restore the selected theme before React mounts, even under the Lambda CSP.
try {
  if (localStorage.getItem("wltheme") === "dark") {
    document.documentElement.dataset.theme = "dark";
  }
} catch {
  // Storage can be disabled in private browsing. Keep the light default.
}

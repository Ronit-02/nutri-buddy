export function configuredAnalysisConnection(configuredUrl: string | undefined, testingToken: string | undefined, development: boolean) {
  const configured = configuredUrl?.trim();
  const token = testingToken?.trim();
  if (!configured) {
    if (token) throw new Error("Set the hosted analysis URL before using a private testing token.");
    return null;
  }
  let url: URL;
  try { url = new URL(configured); }
  catch { throw new Error("The meal analysis URL could not be read. Check the app's testing configuration."); }
  if (url.username || url.password || !["https:", ...(development ? ["http:"] : [])].includes(url.protocol)) {
    throw new Error("Meal analysis requires a secure connection.");
  }
  if (token && (url.protocol !== "https:" || !/^[A-Za-z0-9_-]{32,128}$/.test(token))) {
    throw new Error("Private meal analysis requires an HTTPS URL and a valid testing access token.");
  }
  return { origin: url.origin, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } };
}

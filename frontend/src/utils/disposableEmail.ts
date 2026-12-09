// Blocks throwaway email domains (mailinator and similar) on the public forms.
//
// The list is about 2 MB, so it is NOT bundled with the pages any more: it is
// downloaded in the background after the page is shown. Filling in a form takes
// much longer than the download, so the check is ready before anyone submits.
// Until it has loaded, the check simply passes (the server still verifies every
// email with a one-time code).

let domains: Set<string> | null = null;
let loading: Promise<void> | null = null;

export function preloadDisposableDomains(): Promise<void> {
  if (!loading) {
    loading = import("disposable-email-domains")
      .then(m => { domains = new Set((m.default ?? m) as string[]); })
      .catch(() => { loading = null; });   // try again next time
  }
  return loading;
}

/** Starts the download once the page has finished loading, so it never competes with the page itself. */
export function preloadDisposableDomainsWhenIdle(): void {
  if (typeof window === "undefined") return;
  const start = () => setTimeout(() => void preloadDisposableDomains(), 1500);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

export function isDisposableEmail(value: string): boolean {
  const domain = value.trim().toLowerCase().split("@")[1];
  if (!domain) return false;
  if (!domains) { void preloadDisposableDomains(); return false; }
  return domains.has(domain);
}

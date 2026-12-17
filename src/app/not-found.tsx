/**
 * Fallback 404 outside the localized app tree. Renders its own <html> because the root layout is a pass-through.
 */
export default function RootNotFound() {
  return (
    <html lang="fr-CA">
      <head>
        <title>Page introuvable · Page not found | Escalia</title>
      </head>
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#ffffff", color: "#1a1a1a" }}>
        <main
          style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: "2rem", textAlign: "center" }}
        >
          <div style={{ maxWidth: "28rem" }}>
            <h1 style={{ fontSize: "1.5rem", margin: "0 0 0.5rem" }}>Page introuvable · Page not found</h1>
            <p style={{ margin: "0 0 1.5rem", color: "#555" }}>
              {/* The locale prefix sets the language cookie, then redirects to the clean path (proxy.ts). */}
              <a href="/fr-CA/dashboard" lang="fr-CA">
                Français
              </a>{" "}
              ·{" "}
              <a href="/en-CA/dashboard" lang="en-CA">
                English
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}

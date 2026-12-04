"use client";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <section className="workspace-panel">
    <h1>This page couldn’t load</h1>
    <p>Try loading the workspace page again.</p>
    <button className="workspace-button" onClick={reset}>Try again</button>
  </section>;
}

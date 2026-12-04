"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="card" role="alert" style={{ maxWidth: 520, margin: "40px auto" }}>
      <h3>Something went wrong</h3>
      <p className="muted">This page hit an error. Try again. If it keeps happening, reload the page.</p>
      <div className="row-actions">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card" style={{ maxWidth: 520, margin: "40px auto" }}>
      <h3>Page not found</h3>
      <p className="muted">This page does not exist.</p>
      <Link href="/" className="btn btn-primary">
        Back to dashboard
      </Link>
    </div>
  );
}
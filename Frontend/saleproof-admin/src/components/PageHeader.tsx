export default function PageHeader({ title, desc }: { title: string; desc?: string }) {
  return (
    <header>
      <h1 className="page-title">{title}</h1>
      {desc ? <p className="page-desc">{desc}</p> : null}
    </header>
  );
}
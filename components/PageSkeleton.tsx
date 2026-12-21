export default function PageSkeleton({ title, sub }: { title: string; sub?: string }) {
  return (
    <main className="wrap" aria-busy="true">
      <header className="head">
        <div className="grow">
          <h1>{title}</h1>
          {sub && <p className="sub">{sub}</p>}
        </div>
      </header>
      <div className="skel" style={{ height: 120 }} />
      <div className="skel" style={{ height: 180 }} />
      <div className="skel" style={{ height: 140 }} />
    </main>
  );
}

export default function Loading() {
  return <main className="min-h-screen bg-background px-6 pt-24 md:pl-28" role="status" aria-label="Carregando página"><span className="sr-only">Carregando página…</span><div aria-hidden="true" className="animate-pulse"><div className="h-8 w-48 rounded-lg bg-muted mb-8"/><div className="h-64 rounded-2xl bg-card border border-border"/><div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">{[0,1,2,3].map(i=><div key={i} className="h-40 rounded-xl bg-muted"/>)}</div></div></main>;
}

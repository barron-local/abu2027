export type PageRoute = 'match' | 'engineering' | 'stairs';

export function PageNav({
  active,
  onNavigate,
}: {
  active: PageRoute;
  onNavigate: (next: PageRoute) => void;
}) {
  const items: Array<{ id: PageRoute; label: string }> = [
    { id: 'match', label: 'Match Arena 3D' },
    { id: 'engineering', label: 'Engineering Studio' },
    { id: 'stairs', label: 'Stair Test Bench' },
  ];
  return (
    <nav className="page-switch" aria-label="Workspace pages">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`switch-btn ${active === it.id ? 'is-active' : ''}`}
          aria-current={active === it.id ? 'page' : undefined}
          onClick={() => onNavigate(it.id)}
        >
          {it.label}
        </button>
      ))}
    </nav>
  );
}

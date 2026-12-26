import { useEffect, useState } from 'react';
import { Dashboard } from './components/Dashboard.tsx';
import { PageNav, type PageRoute } from './components/PageNav.tsx';
import { EngineeringPage } from './eng/EngineeringPage.tsx';
import { SimScene } from './scene/SimScene.tsx';
import { StairBenchPage } from './stairs/StairBenchPage.tsx';

function readRoute(): PageRoute {
  if (window.location.hash === '#engineering') return 'engineering';
  if (window.location.hash === '#stairs') return 'stairs';
  return 'match';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(readRoute);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (next: PageRoute) => {
    window.location.hash = `#${next}`;
    setRoute(next);
  };

  if (route === 'engineering') {
    return <EngineeringPage onNavigate={navigate} />;
  }

  if (route === 'stairs') {
    return <StairBenchPage onNavigate={navigate} />;
  }

  return (
    <main className="app-viewport">
      <SimScene />
      <Dashboard onNavigate={navigate} />
    </main>
  );
}

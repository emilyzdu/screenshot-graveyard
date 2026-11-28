import { lazy, Suspense, useEffect } from 'react';
import { completeConnectionFromUrl } from './api/tools';
import './App.css';
import Graveyard from './Graveyard';
import HealthStatus from './HealthStatus';
import { isDemoMode } from './uiMode';
import LiveWorkspace from './shell/LiveWorkspace';

// The visual redesign runs in a frontend-only demo mode: it uses synthetic
// fixtures and never touches the API client. Enable with `?demo=1` or by
// building/running with VITE_UI_MODE=demo (`npm run dev:demo`).
const DemoApp = lazy(() => import('./demo/DemoApp'));
// The Lantern Graveyard (Pixel World) loads on demand: `?view=world`. With
// `?demo=1` it uses synthetic ghosts instead of the API.
const PixelWorld = lazy(() => import('./world/PixelWorld'));
const LumiStudio = import.meta.env.DEV ? lazy(() => import('./world/lumi/studio/ExpressionStudio')) : null;

function App() {
  const params = new URLSearchParams(window.location.search);
  const studio = Boolean(LumiStudio && params.get('view') === 'world' && params.get('lumi') === 'studio');
  useEffect(() => {
    // Returning from a hosted app connection: finish it with the single-use attempt.
    if (!studio && !isDemoMode()) void completeConnectionFromUrl();
  }, [studio]);
  if (studio && LumiStudio) return <Suspense fallback={null}><LumiStudio /></Suspense>;
  if (params.get('view') === 'world') {
    return (
      <Suspense fallback={null}>
        <PixelWorld />
      </Suspense>
    );
  }
  if (isDemoMode()) {
    return (
      <Suspense fallback={null}>
        <DemoApp />
      </Suspense>
    );
  }
  if (params.get('view') !== 'classic') {
    return <LiveWorkspace />;
  }
  return (
    <main className="app">
      <header className="app__header">
        <h1>Screenshot Graveyard</h1>
        <p className="tagline">
          Where screenshots finish their unfinished business.
        </p>
        <HealthStatus />
        <a href="?">Back to the new Workspace</a>
      </header>
      <Graveyard />
    </main>
  );
}
export default App;

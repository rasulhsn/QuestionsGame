import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { useRoute } from './store/router';
import { usePrefs, useReducedMotion } from './store/prefs';
import { useUI } from './store/ui';
import { AppShell } from './components/AppShell';
import { ConfirmHost, PromptHost, ShortcutsDialog, Toaster } from './components/Hosts';
import { Spinner, Button } from './components/ui';
import { applyThemeToDocument } from './theme/themes';
import { isTypingTarget, useGlobalShortcuts } from './lib/shortcuts';
import { t } from './i18n/az';

const loaders = {
  HomePage: () => import('./pages/HomePage'),
  NewGamePage: () => import('./pages/NewGamePage'),
  BankPage: () => import('./pages/BankPage'),
  ParticipantsPage: () => import('./pages/ParticipantsPage'),
  SessionsPage: () => import('./pages/SessionsPage'),
  HistoryPage: () => import('./pages/HistoryPage'),
  StatsPage: () => import('./pages/StatsPage'),
  SettingsPage: () => import('./pages/SettingsPage'),
  GamePage: () => import('./pages/GamePage'),
  ResultsPage: () => import('./pages/ResultsPage'),
  PresentPage: () => import('./pages/PresentPage'),
};

const HomePage = lazy(loaders.HomePage);
const NewGamePage = lazy(loaders.NewGamePage);
const BankPage = lazy(loaders.BankPage);
const ParticipantsPage = lazy(loaders.ParticipantsPage);
const SessionsPage = lazy(loaders.SessionsPage);
const HistoryPage = lazy(loaders.HistoryPage);
const StatsPage = lazy(loaders.StatsPage);
const SettingsPage = lazy(loaders.SettingsPage);
const GamePage = lazy(loaders.GamePage);
const ResultsPage = lazy(loaders.ResultsPage);
const PresentPage = lazy(loaders.PresentPage);

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(e: unknown) {
    console.error(e);
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: false });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-24 text-center">
        <h1 className="text-2xl font-extrabold">{t.errors.boundaryTitle}</h1>
        <p className="text-muted">{t.errors.boundaryText}</p>
        <Button variant="primary" onClick={() => window.location.reload()}>
          {t.errors.reload}
        </Button>
      </div>
    );
  }
}

function Routes() {
  const route = useRoute();
  const [a, b] = route.segments;
  switch (a) {
    case undefined:
      return <HomePage />;
    case 'new':
      return <NewGamePage draftId={route.query.get('draft')} groupId={route.query.get('group')} />;
    case 'bank':
      return <BankPage />;
    case 'participants':
      return <ParticipantsPage />;
    case 'sessions':
      return <SessionsPage />;
    case 'history':
      return b ? <StatsPage id={b} /> : <HistoryPage />;
    case 'settings':
      return <SettingsPage />;
    case 'game':
      return <GamePage id={b ?? ''} />;
    case 'results':
      return <ResultsPage id={b ?? ''} />;
    case 'present':
      return <PresentPage id={b ?? ''} />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  const route = useRoute();
  const theme = usePrefs((s) => s.defaultTheme);
  const motionPref = usePrefs((s) => s.reducedMotion);
  const reduced = useReducedMotion();
  const immersive = ['game', 'present', 'results'].includes(route.segments[0] ?? '');
  useGlobalShortcuts();

  useEffect(() => {
    if (!immersive) applyThemeToDocument(theme);
  }, [theme, immersive]);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', motionPref === 'on');
  }, [motionPref]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '?' && !isTypingTarget(e.target) && useUI.getState().dialogDepth === 0) useUI.getState().setShortcutsOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.path]);
  const perf = usePrefs((s) => s.performanceMode);
  useEffect(() => {
    document.documentElement.classList.toggle('perf', perf);
  }, [perf]);
  // Load every page in the background once the browser is idle, so switching
  // sections never shows a loading spinner (the service worker caches them too).
  useEffect(() => {
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1500));
    idle(() => Object.values(loaders).forEach((load, i) => window.setTimeout(() => void load().catch(() => undefined), i * 120)));
  }, []);

  const content = (
    <ErrorBoundary resetKey={route.path}>
      <Suspense fallback={<Spinner />}>
        <motion.div key={route.path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
          <Routes />
        </motion.div>
      </Suspense>
    </ErrorBoundary>
  );

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      {immersive ? content : <AppShell>{content}</AppShell>}
      <Toaster />
      <ConfirmHost />
      <PromptHost />
      <ShortcutsDialog />
    </MotionConfig>
  );
}

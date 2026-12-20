import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, History, Home, Keyboard, Maximize, Menu, Minimize, PlusCircle, Settings, Users, Volume2, VolumeX, X, Gamepad2 } from 'lucide-react';
import { Logo } from './Logo';
import { IconButton, cx } from './ui';
import { navigate, routes, useRoute } from '../store/router';
import { usePrefs } from '../store/prefs';
import { useUI } from '../store/ui';
import { t } from '../i18n/az';
import { fullscreenToggle, useFullscreenState } from '../lib/shortcuts';
import { Ambient } from '../effects/Ambient';

const NAV = [
  { to: routes.home, label: t.nav.home, icon: Home, match: '' },
  { to: routes.newGame, label: t.nav.newGame, icon: PlusCircle, match: 'new' },
  { to: routes.bank, label: t.nav.bank, icon: BookOpen, match: 'bank' },
  { to: routes.participants, label: t.nav.participants, icon: Users, match: 'participants' },
  { to: routes.sessions, label: t.nav.sessions, icon: Gamepad2, match: 'sessions' },
  { to: routes.history, label: t.nav.history, icon: History, match: 'history' },
  { to: routes.settings, label: t.nav.settings, icon: Settings, match: 'settings' },
];

export function HeaderTools() {
  const muted = usePrefs((s) => s.muted);
  const toggleMute = usePrefs((s) => s.toggleMute);
  const fs = useFullscreenState();
  return (
    <div className="flex items-center gap-1">
      <IconButton label={muted ? t.terms.soundOn : t.terms.soundOff} icon={muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />} onClick={toggleMute} active={muted} />
      <IconButton label={fs ? t.terms.exitFullscreen : t.terms.fullscreen} icon={fs ? <Minimize className="size-5" /> : <Maximize className="size-5" />} onClick={() => void fullscreenToggle()} />
      <span className="hidden sm:contents"><IconButton label={t.common.shortcuts} icon={<Keyboard className="size-5" />} onClick={() => useUI.getState().setShortcutsOpen(true)} /></span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const theme = usePrefs((s) => s.defaultTheme);
  const current = route.segments[0] ?? '';
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  return (
    <div className="app-bg relative min-h-full">
      <Ambient theme={theme} density={0.6} />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-ink">
        {t.app.skipToContent}
      </a>
      <header className="sticky top-0 z-40 border-b border-white/6 bg-[#080D24]/70 backdrop-blur-xl no-print">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <button type="button" onClick={() => go(routes.home)} className="rounded-xl" aria-label={t.nav.home}>
            <Logo size={38} />
          </button>
          <nav aria-label={t.nav.mainNav} className="ml-6 hidden flex-1 items-center gap-1 xl:flex">
            {NAV.slice(1).map((n) => (
              <button
                key={n.to}
                type="button"
                onClick={() => go(n.to)}
                aria-current={current === n.match ? 'page' : undefined}
                className={cx(
                  'inline-flex h-10 items-center gap-2 rounded-xl px-3 font-display text-[14px] font-bold transition',
                  current === n.match ? 'bg-white/10 text-white' : 'text-muted hover:bg-white/6 hover:text-white',
                )}
              >
                <n.icon className="size-4" />
                {n.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <HeaderTools />
            <IconButton label={t.nav.menu} icon={<Menu className="size-5" />} onClick={() => setOpen(true)} className="xl:hidden" />
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} aria-hidden />
            <motion.nav
              aria-label={t.nav.mainNav}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 40 }}
              className="glass-strong absolute right-0 top-0 flex h-full w-[min(340px,88vw)] flex-col gap-1 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <Logo size={34} />
                <IconButton label={t.nav.closeMenu} icon={<X className="size-5" />} onClick={() => setOpen(false)} />
              </div>
              {NAV.map((n) => (
                <button
                  key={n.to}
                  type="button"
                  onClick={() => go(n.to)}
                  aria-current={current === n.match ? 'page' : undefined}
                  className={cx(
                    'flex h-13 items-center gap-3 rounded-2xl px-4 text-left font-display text-base font-bold transition',
                    current === n.match ? 'bg-white/12 text-white' : 'text-muted hover:bg-white/6 hover:text-white',
                  )}
                >
                  <n.icon className="size-5" />
                  {n.label}
                </button>
              ))}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="main" className="relative z-10 mx-auto max-w-[1440px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        {children}
      </main>
    </div>
  );
}

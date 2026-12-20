import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SpinAnimation, ThemeId, WheelSegment } from '../types';
import { WheelController } from './controller';
import { getTheme } from '../theme/themes';
import { usePrefs, useReducedMotion } from '../store/prefs';
import { hasWebGL } from './webgl';
import Wheel2D from './Wheel2D';
import { sound } from '../audio/sound';
import { notify } from '../store/ui';
import { t } from '../i18n/az';

const Wheel3D = lazy(() => import('./Wheel3D'));

let webglWarned = false;

class GLBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[Bilik Çarxı] 3D wheel failed, using 2D:', error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export interface WheelStageProps {
  segments: WheelSegment[];
  rotation: number;
  spin: SpinAnimation | null;
  highlight: number | null;
  theme: ThemeId;
  idleSpeed?: number;
  onSpinEnd?: () => void;
  /** Play ticking sounds while spinning. */
  ticks?: boolean;
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function useWheelRenderer(): '3d' | '2d' {
  const pref = usePrefs((s) => s.renderer);
  if (pref === '2d') return '2d';
  return hasWebGL() ? '3d' : '2d';
}

export function WheelStage({ segments, rotation, spin, highlight, theme, idleSpeed = 0, onSpinEnd, ticks = true, children, className, ariaLabel }: WheelStageProps) {
  const controller = useMemo(() => new WheelController(), []);
  const reduced = useReducedMotion();
  const performance = usePrefs((s) => s.performanceMode);
  const preferred = useWheelRenderer();
  const [glFailed, setGlFailed] = useState(false);
  const renderer = glFailed ? '2d' : preferred;
  const def = getTheme(theme);
  const endRef = useRef(onSpinEnd);
  endRef.current = onSpinEnd;

  controller.reduced = reduced;
  controller.idleSpeed = reduced ? 0 : idleSpeed;
  controller.setSegments(segments, def.wheel);
  controller.setSpin(spin);
  controller.setRest(rotation);
  controller.setHighlight(highlight);

  useEffect(() => {
    controller.onTick = ticks ? (i) => sound.play('tick', { intensity: i }) : null;
    controller.onSpinEnd = () => endRef.current?.();
  }, [controller, ticks]);

  const fail = () => {
    if (!glFailed) {
      setGlFailed(true);
      if (!webglWarned) notify(t.errors.webgl, 'warning');
      webglWarned = true;
    }
  };

  return (
    <div className={className ?? 'relative h-full w-full'} role="img" aria-label={ariaLabel ?? `${t.a11y.wheel}. ${t.a11y.wheelSegments(segments.length)}`}>
      {renderer === '3d' ? (
        <GLBoundary onError={fail}>
          <Suspense fallback={<Wheel2D controller={controller} theme={def} performance={performance} />}>
            <Wheel3D controller={controller} theme={def} performance={performance} onContextLost={fail} />
          </Suspense>
        </GLBoundary>
      ) : (
        <Wheel2D controller={controller} theme={def} performance={performance} />
      )}
      {children}
    </div>
  );
}

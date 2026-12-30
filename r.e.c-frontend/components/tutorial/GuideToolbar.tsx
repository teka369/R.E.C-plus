'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import {
  FiCheck,
  FiChevronDown,
  FiRotateCcw,
  FiVolume2,
  FiVolumeX,
} from 'react-icons/fi';

type GuideModule<Id extends string> = {
  id: Id;
  path: string;
  shortLabel: string;
  label: string;
};

type GuideToolbarProps<Id extends string> = {
  title: string;
  modules: readonly GuideModule<Id>[];
  progress: Partial<Record<Id, boolean>>;
  completedCount: number;
  totalModules: number;
  percentComplete: number;
  currentModule: GuideModule<Id> | null | undefined;
  muted: boolean;
  setMuted: (value: boolean) => void;
  replayCurrentModuleTour: () => void;
};

const focusClass =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rec-primary';

/**
 * The dashboard scrolls at document level. Reserve the actual sticky footer
 * height for scrollIntoView/anchor navigation and reveal covered tab targets.
 * This runs only while the guide is visible, without changing page layout or
 * the tour provider's progress and launch rules.
 */
function useGuideScrollSpace() {
  const dockRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const dock = dockRef.current;
    const content = dock?.closest('.dashboard-content');
    if (!dock || !content) return;
    const root = document.documentElement;
    let frame = 0;
    const property = '--rec-guide-scroll-space';
    const update = () => {
      const sticky = getComputedStyle(dock).position === 'sticky';
      root.style.setProperty(
        property,
        sticky
          ? `${Math.ceil(dock.getBoundingClientRect().height) + 8}px`
          : '0px',
      );
    };
    const revealFocus = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || dock.contains(target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (
          document.activeElement !== target ||
          document.body.classList.contains('driver-active')
        )
          return;
        if (getComputedStyle(dock).position !== 'sticky') return;
        const rect = target.getBoundingClientRect();
        const footer = dock.getBoundingClientRect();
        if (
          rect.bottom > footer.top &&
          rect.top < footer.bottom &&
          rect.right > footer.left &&
          rect.left < footer.right
        ) {
          target.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
            behavior: 'instant',
          });
        }
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(dock);
    window.addEventListener('resize', update);
    content.addEventListener('focusin', revealFocus);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      content.removeEventListener('focusin', revealFocus);
      cancelAnimationFrame(frame);
      root.style.removeProperty(property);
    };
  }, []);
  return dockRef;
}

export default function GuideToolbar<Id extends string>({
  title,
  modules,
  progress,
  completedCount,
  totalModules,
  percentComplete,
  currentModule,
  muted,
  setMuted,
  replayCurrentModuleTour,
}: GuideToolbarProps<Id>) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const disclosureRef = useRef<HTMLButtonElement>(null);
  const dockRef = useGuideScrollSpace();
  const nextSuggested = modules.find((module) => !progress[module.id]);

  return (
    <aside
      ref={dockRef}
      aria-label={title}
      className="rec-guide-dock sticky bottom-0 z-[38] -mx-3 mt-4 shrink-0 border-t border-rec-border-default bg-rec-bg-base/95 px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md sm:-mx-4 lg:-mx-6 xl:-mx-8"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.stopPropagation();
          setExpanded(false);
          disclosureRef.current?.focus();
        }
      }}
    >
      <div className="mx-auto max-w-[1240px] rounded-xl border border-rec-border-default bg-rec-bg-elevated px-2 py-1.5 shadow-sm sm:px-3">
        <div className="flex items-center gap-1.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="text-xs font-semibold text-rec-text-primary sm:text-sm">
                {title}
              </p>
              <span className="text-xs font-semibold tabular-nums text-rec-text-primary">
                {completedCount}/{totalModules} · {percentComplete}%
              </span>
            </div>
            <div
              className="mt-1 h-1.5 overflow-hidden rounded-full bg-rec-bg-muted"
              role="progressbar"
              aria-valuenow={percentComplete}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progreso de guías por sección"
            >
              <div
                className="h-full rounded-full bg-rec-primary motion-safe:transition-[width] motion-safe:duration-300"
                style={{ width: `${percentComplete}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              replayCurrentModuleTour();
            }}
            disabled={!currentModule}
            aria-label="Repetir guía de esta sección"
            title={
              currentModule
                ? `Repetir guía: ${currentModule.label}`
                : 'No hay guía para esta pantalla'
            }
            className={`flex min-h-11 shrink-0 items-center justify-center gap-1 rec-btn-primary rounded-lg px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 ${focusClass}`}
          >
            <FiRotateCcw aria-hidden="true" className="size-4" />
            Repetir
          </button>
          <button
            ref={disclosureRef}
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={
              expanded
                ? 'Menos: ocultar secciones y voz'
                : 'Más: mostrar secciones y voz'
            }
            onClick={() => setExpanded((value) => !value)}
            className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border border-rec-border-default px-2 text-xs font-semibold text-rec-text-secondary hover:bg-rec-bg-muted ${focusClass}`}
          >
            <span>{expanded ? 'Menos' : 'Más'}</span>
            <FiChevronDown
              aria-hidden="true"
              className={`size-5 motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
        <div
          id={detailsId}
          hidden={!expanded}
          className="mt-2 max-h-[min(35dvh,16rem)] overflow-y-auto overscroll-contain border-t border-rec-border-default pt-2"
        >
          {currentModule && (
            <p className="mb-2 text-xs text-rec-text-secondary">
              Sección actual:{' '}
              <strong className="text-rec-text-primary">
                {currentModule.label}
              </strong>
            </p>
          )}
          <nav
            aria-label="Secciones de la guía"
            className="flex flex-wrap gap-1.5 p-1"
          >
            {modules.map((module) => {
              const done = Boolean(progress[module.id]);
              const active = currentModule?.id === module.id;
              return (
                <Link
                  key={module.id}
                  href={module.path}
                  prefetch={false}
                  aria-current={active ? 'location' : undefined}
                  aria-label={`${module.label}, ${done ? 'guía completada' : 'guía pendiente'}`}
                  onClick={() => {
                    setExpanded(false);
                    disclosureRef.current?.focus();
                  }}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-semibold ${done ? 'bg-rec-success-bg text-rec-text-primary' : 'bg-rec-bg-muted text-rec-text-secondary hover:bg-rec-bg-subtle'} ${active ? 'ring-2 ring-rec-primary' : ''} ${focusClass}`}
                >
                  {done && <FiCheck aria-hidden="true" className="size-3.5" />}
                  {module.shortLabel}
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
            {nextSuggested ? (
              <p className="min-w-0 flex-1 text-xs text-rec-text-secondary">
                Siguiente sugerencia:{' '}
                <Link
                  href={nextSuggested.path}
                  prefetch={false}
                  onClick={() => {
                    setExpanded(false);
                    disclosureRef.current?.focus();
                  }}
                  className={`font-semibold text-rec-text-primary underline underline-offset-2 ${focusClass}`}
                >
                  {nextSuggested.label}
                </Link>
              </p>
            ) : (
              <p className="text-xs text-rec-text-primary">
                ¡Completaste todas las guías!
              </p>
            )}
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              className={`flex min-h-11 items-center gap-1.5 rounded-lg border border-rec-border-default px-3 text-xs font-semibold text-rec-text-secondary hover:bg-rec-bg-muted ${focusClass}`}
            >
              {muted ? (
                <FiVolumeX aria-hidden="true" className="size-4" />
              ) : (
                <FiVolume2 aria-hidden="true" className="size-4" />
              )}
              {muted ? 'Activar voz' : 'Silenciar voz'}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

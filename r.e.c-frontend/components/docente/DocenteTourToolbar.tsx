'use client';

import GuideToolbar from '@/components/tutorial/GuideToolbar';
import { DOCENTE_TOUR_MODULES } from '@/lib/docenteTour/modules';
import { useDocenteTourOptional } from './DocenteTourProvider';

export default function DocenteTourToolbar() {
  const ctx = useDocenteTourOptional();
  if (!ctx?.guideBarVisible) return null;

  return (
    <GuideToolbar
      title="Guía docente"
      modules={DOCENTE_TOUR_MODULES}
      progress={ctx.progress}
      completedCount={ctx.completedCount}
      totalModules={ctx.totalModules}
      percentComplete={ctx.percentComplete}
      currentModule={ctx.currentModule}
      muted={ctx.muted}
      setMuted={ctx.setMuted}
      replayCurrentModuleTour={ctx.replayCurrentModuleTour}
    />
  );
}

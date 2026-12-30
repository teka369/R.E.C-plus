'use client';

import GuideToolbar from '@/components/tutorial/GuideToolbar';
import { ESTUDIANTE_TOUR_MODULES } from '@/lib/estudianteTour/modules';
import { useEstudianteTourOptional } from './EstudianteTourProvider';

export default function EstudianteTourToolbar() {
  const ctx = useEstudianteTourOptional();
  if (!ctx?.guideBarVisible) return null;

  return (
    <GuideToolbar
      title="Guía estudiante"
      modules={ESTUDIANTE_TOUR_MODULES}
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

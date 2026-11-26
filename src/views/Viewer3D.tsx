import { useEffect, useRef } from 'react';
import { mountViewer, type ViewerHandle, type ViewerScene } from '../viewer/viewer.js';

/**
 * Mount point for the 3D viewer. Static markup is just the empty div, which the HTML
 * export fills in. A change of model or screens mounts the viewer afresh; a change of
 * surface images is applied in place, so the camera stays where it was put.
 */
export function Viewer3D({ scene, className = 'viewer keep' }: { scene: ViewerScene; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const handle = useRef<ViewerHandle | null>(null);
  const applied = useRef('');
  const screens = JSON.stringify(scene.screens);
  const surfaces = JSON.stringify(scene.surfaces ?? []);
  const latest = useRef(surfaces);
  latest.current = surfaces;
  const { model } = scene;

  useEffect(() => {
    applied.current = latest.current;
    const viewer = mountViewer(ref.current!, { screens: JSON.parse(screens), model, surfaces: JSON.parse(latest.current) });
    handle.current = viewer;
    return () => {
      handle.current = null;
      viewer.destroy();
    };
  }, [screens, model]);

  useEffect(() => {
    if (!handle.current || applied.current === surfaces) return;
    applied.current = surfaces;
    handle.current.setSurfaces(JSON.parse(surfaces));
  }, [surfaces]);

  return <div ref={ref} className={className} data-viewer />;
}

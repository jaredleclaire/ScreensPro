import { useEffect, useRef, type RefObject } from 'react';
import { mountViewer, type ViewerHandle, type ViewerScene } from '../viewer/viewer.js';

/**
 * Mount point for the 3D viewer. Static markup is just the empty div, which the HTML
 * export fills in. A change of model or screens mounts the viewer afresh; a change of
 * surface images, of the default view or of the background is applied in place, so the
 * camera stays where it was put. `handle`, when given, is kept pointing at the mounted viewer.
 */
export function Viewer3D({ scene, className = 'viewer keep', handle: outer }: { scene: ViewerScene; className?: string; handle?: RefObject<ViewerHandle | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const handle = useRef<ViewerHandle | null>(null);
  const applied = useRef('');
  const appliedCamera = useRef('');
  const screens = JSON.stringify(scene.screens);
  const surfaces = JSON.stringify(scene.surfaces ?? []);
  const camera = JSON.stringify(scene.camera ?? null);
  const background = scene.background;
  const latest = useRef({ surfaces, camera, background });
  latest.current = { surfaces, camera, background };
  const { model } = scene;

  useEffect(() => {
    applied.current = latest.current.surfaces;
    appliedCamera.current = latest.current.camera;
    const viewer = mountViewer(ref.current!, { screens: JSON.parse(screens), model, surfaces: JSON.parse(latest.current.surfaces), camera: JSON.parse(latest.current.camera) ?? undefined, background: latest.current.background });
    handle.current = viewer;
    if (outer) outer.current = viewer;
    return () => {
      handle.current = null;
      if (outer) outer.current = null;
      viewer.destroy();
    };
  }, [screens, model, outer]);

  useEffect(() => {
    if (!handle.current || applied.current === surfaces) return;
    applied.current = surfaces;
    handle.current.setSurfaces(JSON.parse(surfaces));
  }, [surfaces]);

  useEffect(() => {
    if (!handle.current || appliedCamera.current === camera) return;
    appliedCamera.current = camera;
    handle.current.setHome(JSON.parse(camera) ?? undefined);
  }, [camera]);

  useEffect(() => {
    handle.current?.setBackground(background);
  }, [background]);

  return <div ref={ref} className={className} data-viewer />;
}

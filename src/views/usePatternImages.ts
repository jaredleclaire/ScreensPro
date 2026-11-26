import { useEffect, useRef, useState } from 'react';
import type { Project, Screen } from '../core/types';
import { nativePatternImages } from '../render/surfacePatterns';

/**
 * Native test patterns for `screens`, as PNG data URLs by screen id, redrawn when any of
 * them, the logo or the display unit changes. The previous images stay until the new ones
 * are drawn, so the model does not flash plain in between.
 */
export function usePatternImages(project: Project, screens: Screen[], maxSide: number): Record<string, string> {
  const key = screens.length ? JSON.stringify({ screens, unit: project.settings.displayUnit, logo: project.logo?.data ?? null, maxSide }) : '';
  const latest = useRef(project);
  latest.current = project;
  const [images, setImages] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!key) {
      setImages({});
      return;
    }
    let live = true;
    const { screens: wanted } = JSON.parse(key) as { screens: Screen[] };
    void nativePatternImages(latest.current, wanted, maxSide).then(
      (next) => live && setImages(next),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key, maxSide]);
  return images;
}

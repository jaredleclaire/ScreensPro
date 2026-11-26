import { useEffect, useState } from 'react';
import { projectSurfaces, readModel, surfaceKey } from '../core/surfaces';
import type { Screen, SetModel } from '../core/types';
import { drawFrontPicture, type FrontPicture } from '../render/frontUnderlay';

/**
 * The set model's front view as a picture, drawn while `enabled` and redrawn when the
 * model or the screens its surfaces show change. Null without a readable model.
 */
export function useFrontPicture(model: SetModel | null, screens: Screen[], enabled: boolean): FrontPicture | null {
  const glb = enabled ? (readModel(model)?.glb ?? null) : null;
  // Surfaces showing a screen are drawn in its color, so the key is what each one shows.
  const colors = glb
    ? JSON.stringify(
        projectSurfaces(model, screens).flatMap((s) => {
          const color = s.screenId && screens.find((x) => x.id === s.screenId)?.color;
          return color ? [[surfaceKey(s.object, s.material), color]] : [];
        }),
      )
    : '';
  const [picture, setPicture] = useState<FrontPicture | null>(null);
  // The previous picture stays until the next one is drawn, then its URL is released.
  const show = (p: FrontPicture | null) =>
    setPicture((old) => {
      if (old && old !== p) URL.revokeObjectURL(old.url);
      return p;
    });
  useEffect(() => {
    if (!glb) {
      show(null);
      return;
    }
    let live = true;
    const byKey = new Map<string, string>(JSON.parse(colors));
    void drawFrontPicture(glb, (object, material) => byKey.get(surfaceKey(object, material))).then(
      (p) => {
        if (live) show(p);
        else if (p) URL.revokeObjectURL(p.url);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [glb, colors]);
  useEffect(() => () => show(null), []);
  return picture;
}

import { useRef, useState } from 'react';
import { encodeBase64, modelBytes } from '../core/scene';
import { useStore } from '../state/store';
import { readGlb } from '../viewer/viewer.js';

export const mb = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

/**
 * Import, replace or remove the project's set model. A replacement keeps the surfaces set
 * by hand and the name matching switch, since a re-export usually keeps its names.
 */
export function SetModelControl() {
  const { project, dispatch } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const { model } = project;

  const load = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { stats } = readGlb(bytes);
      const kept = model ? { ...(model.matchNames === false ? { matchNames: false } : {}), ...(model.surfaces?.length ? { surfaces: model.surfaces } : {}) } : {};
      dispatch({ type: 'setModel', model: { name: file.name, data: encodeBase64(bytes), ...stats, ...kept } });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be read.');
    }
  };

  return (
    <fieldset>
      <legend>Set model</legend>
      {model ? (
        <span>
          <strong>{model.name}</strong>
          <br />
          {mb(modelBytes(model))} · {model.meshes.toLocaleString()} {model.meshes === 1 ? 'mesh' : 'meshes'} · {model.triangles.toLocaleString()} triangles · {model.textures} {model.textures === 1 ? 'texture' : 'textures'}
        </span>
      ) : (
        <span className="field-hint">A .glb exported from Blender or another 3D tool, with its materials and textures. Turn compression off in the export settings.</span>
      )}
      {model && <span className="field-hint">Shared by every spec sheet in this project. It adds about {mb(model.data.length)} to the project file and to each HTML export.</span>}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      <input
        ref={input}
        type="file"
        accept=".glb,model/gltf-binary"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = '';
        }}
      />
      <div className="block-add">
        <button type="button" className={model ? undefined : 'primary'} onClick={() => input.current?.click()}>
          {model ? 'Replace…' : 'Import .glb…'}
        </button>
        {model && (
          <button type="button" onClick={() => dispatch({ type: 'setModel', model: null })}>
            Remove
          </button>
        )}
      </div>
    </fieldset>
  );
}

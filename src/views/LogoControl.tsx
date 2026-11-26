import { useRef, useState } from 'react';
import { readLogo } from '../render/logo';
import { useStore } from '../state/store';

/** Upload, replace or remove the project's logo. */
export function LogoControl() {
  const { project, dispatch } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const { logo } = project;

  const load = async (file: File) => {
    try {
      dispatch({ type: 'setLogo', logo: await readLogo(file) });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be read.');
    }
  };

  return (
    <fieldset>
      <legend>Logo</legend>
      {logo ? (
        <>
          <div className="logo-preview">
            <img src={logo.data} alt={`Logo: ${logo.name}`} />
          </div>
          <span className="field-hint">
            {logo.name} · {logo.width} × {logo.height}. Shown in the header of every spec sheet and, when ticked on the Patterns tab, on each screen's test pattern.
          </span>
          <label className="check">
            <input type="checkbox" checked={!!logo.onDark} onChange={(e) => dispatch({ type: 'setLogo', logo: { ...logo, onDark: e.target.checked } })} />
            Dark panel behind it on spec sheets
          </label>
          <span className="field-hint">For a light logo, which would otherwise vanish on white paper.</span>
        </>
      ) : (
        <span className="field-hint">A PNG with a transparent background works best. It is shown in the header of every spec sheet and can be drawn on the test patterns.</span>
      )}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = '';
        }}
      />
      <div className="block-add">
        <button type="button" onClick={() => input.current?.click()}>
          {logo ? 'Replace…' : 'Upload logo…'}
        </button>
        {logo && (
          <button type="button" onClick={() => dispatch({ type: 'setLogo', logo: null })}>
            Remove
          </button>
        )}
      </div>
    </fieldset>
  );
}

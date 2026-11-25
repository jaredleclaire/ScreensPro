/** Turn a display name into a safe file name stem. */
export const fileStem = (name: string, fallback: string) => name.trim().replace(/[^\w.-]+/g, '_') || fallback;

/** Save text or binary data to the user's downloads. */
export function download(fileName: string, data: BlobPart | BlobPart[], type: string): void {
  const url = URL.createObjectURL(new Blob(Array.isArray(data) ? data : [data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

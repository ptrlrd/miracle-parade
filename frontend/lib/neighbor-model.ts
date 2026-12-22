export const SMALL_MODEL_FOLDER = "e2";

export function neighborModelSources(base: string, id: string): { src: string; fallback: string } {
  return {
    src: `${base}/${SMALL_MODEL_FOLDER}/${id}.glb`,
    fallback: `${base}/e/${id}.glb`,
  };
}

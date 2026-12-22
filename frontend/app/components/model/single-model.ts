import { boundsOf, loadModel, OrbitStage, prefersStillness } from "./orbit-stage";

export interface MountedModel {
  dispose: () => void;
}

async function loadWithFallback(url: string, fallback?: string) {
  if (!fallback) return loadModel(url);
  return loadModel(url).catch(() => loadModel(fallback));
}

export async function mountModel(host: HTMLElement, url: string, fallback?: string): Promise<MountedModel> {
  const model = await loadWithFallback(url, fallback);
  const stage = new OrbitStage(host, prefersStillness());
  model.scene.traverse((child) => {
    child.frustumCulled = false;
  });
  stage.scene.add(model.scene);
  stage.frame(boundsOf(model.scene), { tilt: 14 });
  return { dispose: () => stage.dispose() };
}

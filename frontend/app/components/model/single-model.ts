import { boundsOf, loadModel, OrbitStage, prefersStillness } from "./orbit-stage";

export interface MountedModel {
  dispose: () => void;
}

export async function mountModel(host: HTMLElement, url: string): Promise<MountedModel> {
  const model = await loadModel(url);
  const stage = new OrbitStage(host, prefersStillness());
  model.scene.traverse((child) => {
    child.frustumCulled = false;
  });
  stage.scene.add(model.scene);
  stage.frame(boundsOf(model.scene), { tilt: 14 });
  return { dispose: () => stage.dispose() };
}

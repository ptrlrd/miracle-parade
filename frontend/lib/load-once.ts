export function loadOnce<T>(importer: () => Promise<T>): () => Promise<T | null> {
  let pending: Promise<T | null> | null = null;
  return () => {
    pending ??= new Promise<T>((resolve) => resolve(importer())).catch(() => {
      pending = null;
      return null;
    });
    return pending;
  };
}

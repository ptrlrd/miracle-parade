export const HOYOLAB_PATH = "/account/hoyolab";

const PRIVATE_PATH = new RegExp(`^(?:/[a-z]{3})?${HOYOLAB_PATH}/?$`);

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PATH.test(pathname);
}

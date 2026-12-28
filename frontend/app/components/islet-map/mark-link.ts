import { currentAccount, recheckAccount } from "@/app/components/account/account-store";
import { editorApi } from "@/lib/editor-api";
import { browserStore, MarkQueue, type MarkChange, type MarkLink } from "@/lib/islet-marks";

async function recheck(): ReturnType<MarkLink["recheck"]> {
  const check = await recheckAccount();
  if (!check.answered) return "unknown";
  if (!check.userId) return "signedOut";
  const account = currentAccount();
  return account.status === "signedIn" && account.me.permissions.publishDirectly ? "editor" : "member";
}

const link: MarkLink = {
  send: async ({ islet, id, marker }) => (await editorApi.submitEdit(islet, { markers: { [id]: marker } })).id,
  findSaved: async ({ islet, id }: MarkChange) => {
    const history = await editorApi.history(islet);
    const saved = history.find(
      (revision) => revision.status === "approved" && revision.diff.some((change) => change.path === `markers.${id}`),
    );
    return saved?.id ?? null;
  },
  recheck,
  wait: (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
};

let queue: MarkQueue | null = null;

export function markQueue(): MarkQueue {
  queue ??= new MarkQueue(link, browserStore);
  return queue;
}

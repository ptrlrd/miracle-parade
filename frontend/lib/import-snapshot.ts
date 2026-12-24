export type Known<T> = { known: true; value: T } | { known: false };

export function known<T>(value: T): Known<T> {
  return { known: true, value };
}

export const UNKNOWN: Known<never> = { known: false };

export interface AccountImportPlan {
  commitFriends: boolean;
  keepFriendsStaged: boolean;
  commitPrices: boolean;
  keepPricesStaged: boolean;
}

export function accountImportPlan(input: {
  friends: Known<unknown>;
  prices: Known<unknown>;
  importsFriends: boolean;
  importsPrices: boolean;
}): AccountImportPlan {
  return {
    commitFriends: input.importsFriends && input.friends.known,
    keepFriendsStaged: input.importsFriends && !input.friends.known,
    commitPrices: input.importsPrices && input.prices.known,
    keepPricesStaged: input.importsPrices && !input.prices.known,
  };
}

export function visitorImportPlan(previous: Known<unknown>): { commit: boolean } {
  return { commit: previous.known };
}

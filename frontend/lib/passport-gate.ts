export type PassportPanelView = "card" | "loading" | "empty";

export function passportPanelView(input: {
  playerEmpty: boolean;
  serverHasPassport: boolean;
  profileSynced: boolean;
  stateTried: boolean;
}): PassportPanelView {
  if (!input.playerEmpty || input.serverHasPassport) return "card";
  return input.profileSynced && input.stateTried ? "empty" : "loading";
}

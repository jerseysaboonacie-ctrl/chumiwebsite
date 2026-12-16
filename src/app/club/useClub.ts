import { useSyncExternalStore } from "react";
import { browserStore } from "../device.ts";
import { createClub } from "./store.ts";
import { CLUB_ON } from "./types.ts";
import type { Club, ClubData } from "./types.ts";

export const club: Club = /* @__PURE__ */ createClub(CLUB_ON ? browserStore() : null);
export const useClub = (): ClubData => useSyncExternalStore(club.subscribe, club.data);

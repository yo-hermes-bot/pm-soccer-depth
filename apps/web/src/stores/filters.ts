import { defineStore } from "pinia";

import { DEFAULT_DEPTH_DOMAIN } from "../shared/constants";
import type { GameMeta, Outcome, VenueMeta } from "../shared/types";
import { useDataStore } from "./data";
import { useGameStore } from "./game";

interface FiltersState {
  order: string[];
  hidden: string[];
  initialized: string | null;
  depthDomains: Record<string, string>;
  depthLog: boolean;
}

export const useFiltersStore = defineStore("filters", {
  state: (): FiltersState => ({
    order: [],
    hidden: [],
    initialized: null,
    depthDomains: {},
    depthLog: false,
  }),
  getters: {
    depthDomain(state): string {
      const outcome = useDataStore().outcome;
      return state.depthDomains[outcome] ?? DEFAULT_DEPTH_DOMAIN;
    },
    teamVenues(state): VenueMeta[] {
      const meta = useGameStore().meta;
      if (!meta) return [];
      const bySlug = new Map(meta.venues.map((venue) => [venue.slug, venue]));
      return state.order
        .map((slug) => bySlug.get(slug))
        .filter((venue): venue is VenueMeta => !!venue);
    },
    visibleTeamVenues(): VenueMeta[] {
      return this.teamVenues.filter(
        (venue) => !this.hidden.includes(venue.slug),
      );
    },
    aggregateVenue(): VenueMeta | null {
      return (
        useGameStore().meta?.venues.find((venue) => venue.slug === "all") ??
        null
      );
    },
    visibleVenues(): VenueMeta[] {
      const aggregate = this.aggregateVenue;
      return aggregate
        ? [...this.visibleTeamVenues, aggregate]
        : this.visibleTeamVenues;
    },
    isVisible(state) {
      return (slug: string): boolean => !state.hidden.includes(slug);
    },
  },
  actions: {
    init(meta: GameMeta) {
      if (this.initialized === meta.game) return;
      this.initialized = meta.game;
      this.order = meta.venues
        .filter((venue) => venue.slug !== "all")
        .map((venue) => venue.slug);
      this.hidden = meta.venues
        .filter((venue) => venue.low_data)
        .map((venue) => venue.slug);
    },
    toggle(slug: string) {
      this.hidden = this.hidden.includes(slug)
        ? this.hidden.filter((item) => item !== slug)
        : [...this.hidden, slug];
    },
    move(from: number, to: number) {
      if (from === to || from < 0 || to < 0) return;
      const next = [...this.order];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      this.order = next;
    },
    setDepthDomain(key: string, outcome: Outcome) {
      this.depthDomains = { ...this.depthDomains, [outcome]: key };
    },
    toggleLog() {
      this.depthLog = !this.depthLog;
    },
    reset() {
      const meta = useGameStore().meta;
      this.initialized = null;
      this.depthDomains = {};
      this.depthLog = false;
      if (meta) this.init(meta);
    },
  },
});

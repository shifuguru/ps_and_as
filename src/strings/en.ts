/**
 * Centralized in-app text, grouped by feature area — similar in spirit to GTA's
 * .GXT text tables: one place to find/edit any string instead of hunting through
 * components. Add new entries to the matching category (or start a new one),
 * then import `strings` where the text is used.
 */
export const strings = {
  common: {
    back: "Back",
    leave: "Leave",
    cancel: "Cancel",
    ok: "OK",
    loading: "Loading…",
  },
  menu: {
    title: "P's & A's",
    subtitle: "Presidents & Assholes",
  },
  achievements: {
    tabAchievements: "Achievements",
    tabTitles: "Titles",
    loadingProfile: "Loading Profile…",
  },
  updateLog: {
    screenTitle: "What's New",
    updatesEyebrow: "Updates",
    timezoneHint: "Times are currently shown as NZ Time.",
    recentUpdatesHeading: "Recent Updates",
    weAreWatchingHeading: "Bug Hunt!",
    weAreWatchingHint: "Found a bug? Let us know on Instagram @psandasofficial.",
    instagramAt: "@psandasofficial",
  },
  alerts: {
    removeAdsThanksTitle: "Thank you!",
    removeAdsThanksMessage:
      "Your account has been upgraded. Forced ads will no longer appear on this Google-linked account.",
    removeAdsPendingTitle: "Purchase received.",
    removeAdsPendingMessage: "Syncing your purchase. If ads persist after a few minutes, restart the app or contact us on Instagram.",
  },
  support: {
    playerHubMessage:
      "Made by a small team in New Zealand. Support us on Ko-fi to help cover server costs.",
  },
} as const;

export type Strings = typeof strings;

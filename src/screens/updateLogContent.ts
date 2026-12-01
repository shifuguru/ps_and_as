export type UpdateEntry = {
  /** NZST/NZDT ISO instant (+12:00 or +13:00) — displayed in Pacific/Auckland. */
  publishedAt: string;
  title: string;
  items: string[];
};

export type KnownIssue = {
  title: string;
  status: "Looking into it" | "Fix shipped" | "Monitoring";
  note: string;
  /** When this issue note was last updated (NZST/NZDT ISO). */
  updatedAt?: string;
};

export const UPDATE_LOG_TAGLINE =
  "Updates and improvements";

export { formatUpdateTimestamp } from "../utils/formatLocalDateTime";

/** Author changelog times in NZST wall clock (UTC+12). Use nzdt() during daylight saving. */
export function nzst(local: string): string {
  const base = local.length === 16 ? `${local}:00` : local;
  return `${base}+12:00`;
}

export function nzdt(local: string): string {
  const base = local.length === 16 ? `${local}:00` : local;
  return `${base}+13:00`;
}

export const UPDATE_ENTRIES: UpdateEntry[] = [
  {
    publishedAt: nzst("2026-08-20T16:09"),
    title: "Online Reliability",
    items: [
      "Fixes to make sure online tables are more reliable",
    ],
  },
  {
    publishedAt: nzst("2026-08-14T22:13"),
    title: "Rejoin previous games",
    items: [
      "Your previous online table now appears in the Player Hub",
      "Rejoin instantly without lobby selection",
    ],
  },
  {
    publishedAt: nzst("2026-08-14T00:12"),
    title: "Achievements and Titles",
    items: [
      "Achievements and Title Tracks now sit in swipeable profile tabs",
      "Move between Achievement and Title Track progress",
      "Title Tracks can be selected to display a given Title",
    ],
  },
  {
    publishedAt: nzst("2026-08-13T23:39"),
    title: "Online tables are easier to join and talk in",
    items: [
      "Room names, party counts, and lobby actions are now a lot clearer",
      "Quick chat messages appear above players who send them",
    ],
  },
  {
    publishedAt: nzst("2026-08-13T23:04"),
    title: "CPU Difficulty Improvements",
    items: [
      "CPU opponents can now lead Tricks with Doubles, Triples, and Quads!",
    ],
  },
  {
    publishedAt: nzst("2026-08-13T00:30"),
    title: "Joker play flow",
    items: [
      "Jokers now clear the trick automatically after a short delay",
    ],
  },
  {
    publishedAt: nzst("2026-08-12T10:31"),
    title: "Titles, Daily XP Rewards, and more reasons to return",
    items: [
      "Titles can now be earned from your career and selected from your profile",
      "Daily login rewards add XP when you claim them",
      "Achievement progress and XP are now more visible",
    ],
  },
  {
    publishedAt: nzst("2026-08-06T16:28"),
    title: "Rules and daily rewards",
    items: [
      "In-game Rules page updated with clearer house rule descriptions",
      "Tap daily challenges to claim and receive XP",
    ],
  },
  {
    publishedAt: nzst("2026-08-04T22:16"),
    title: "Rules and Progress easier to find",
    items: [
      "Game Rules, Settings, and Achievements can now be found from the Player Hub",
      "Rules button available from the table when you need a reminder",
    ],
  },
  {
    publishedAt: nzst("2026-08-03T15:51"),
    title: "Google Sync",
    items: [
      "Clearer indication when your profile is linked to Google",
      "Sync reports your Level and XP after the transfer, including when cloud progress is empty",
    ],
  },
  {
    publishedAt: nzst("2026-07-21T23:59"),
    title: "July — Player Hub and mobile improvements",
    items: [
      "A new Player Hub consolidates your Profile, Achievements, and Game Mode selection all in one place",
      "Achievements now show prestige ranks, career totals, and rarity colours",
      "Runs and 10s have clearer in-game guidance; table display is cleaner",
      "Dark mode is now default; in-app browsers redirect to full browser",
      "Mobile and home screen install have improved layout and portrait locking",
    ],
  },
  {
    publishedAt: nzst("2026-06-30T23:59"),
    title: "June — On Top, online tables, and advanced rules",
    items: [
      "On Top turns work after 10s and Runs; Runs support extensions and step-backs",
      "10 Lower now requires matching card count; Quad Bombs and Quad Runs added",
      "Online: public browsing, room codes, spectator mode, two-player dead hand, rejoin, and role trades",
      "Bot tables and Quick Game: fixed stuck turns, late passes, and round transitions",
      "Runs and tricks award XP; profiles, achievements, and player shouts track long-term progress",
      "Mobile and home screen install: responsive layouts, card animations, clearer turn controls",
    ],
  },
  {
    publishedAt: nzst("2026-05-31T23:59"),
    title: "May — full table launch",
    items: [
      "Complete core loop: shed, finish, claim role, trade cards, deal next round",
      "President/Asshole roles persist and affect card trades in the next deal",
      "Advanced rules: Runs, 10 Higher/Lower, On Top, Jokers, four-of-a-kind, Quad Bombs/Runs",
      "Online play: rooms, spectators, two-player dead hand, CPU opponents, up to 8 players",
      "Achievements, XP, career stats, Quick Game progression, and felt themes",
    ],
  },
];

export const KNOWN_ISSUES: KnownIssue[] = [
  {
    title: "Achievement stats in lobbies",
    status: "Monitoring",
    updatedAt: nzst("2026-05-28T17:36"),
    note: "You can view your own achievements from a player profile. Other players' progress isn't shared yet.",
  },
];

/** Latest publish/update instant across entries and known issues (ISO). */
export function latestUpdateLogTimestamp(): string {
  let latest = 0;
  for (const entry of UPDATE_ENTRIES) {
    latest = Math.max(latest, Date.parse(entry.publishedAt));
  }
  for (const issue of KNOWN_ISSUES) {
    if (issue.updatedAt) {
      latest = Math.max(latest, Date.parse(issue.updatedAt));
    }
  }
  return new Date(latest).toISOString();
}

/** Count update entries and known-issue updates newer than last seen (ISO). */
export function countUnreadUpdateNotifications(lastSeenAt: string | null): number {
  const seenMs = lastSeenAt ? Date.parse(lastSeenAt) : Number.NEGATIVE_INFINITY;
  let count = 0;
  for (const entry of UPDATE_ENTRIES) {
    if (Date.parse(entry.publishedAt) > seenMs) count += 1;
  }
  for (const issue of KNOWN_ISSUES) {
    if (issue.updatedAt && Date.parse(issue.updatedAt) > seenMs) count += 1;
  }
  return count;
}

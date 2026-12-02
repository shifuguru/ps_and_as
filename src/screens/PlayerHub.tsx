/**
 * Player Hub home — presentation layer over canonical PlayerStats.
 *
 * Panel order (player interest):
 * Brand → Pitch → Identity → Rules → (slide: Play local | Online friends) →
 * (A2HS) → Daily → Next Achievement → Recent Unlock → Journey → Friends →
 * Stats → What's New → Support
 * Play: primary "Play" vs AI; inline online panel for friends play.
 *
 * Deferred (need telemetry or session handoff — not built here):
 * - Last Match panel after round complete
 * - Run Master / Longest Run / Tens featured stats
 * - Friends live, titles, desktop rail, IPP public profiles
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StyleProp,
  ViewStyle,
  Platform,
  Animated,
  Easing,
} from "react-native";
import ScreenContainer from "../components/ScreenContainer";
import AddToHomeScreenBanner from "../components/AddToHomeScreenBanner";
import BlurPanel from "../components/BlurPanel";
import ProgressMeter from "../components/ProgressMeter";
import AppButton from "../components/ui/AppButton";
import KofiButton from "../components/ui/KofiButton";
import AvatarRewardBorder from "../components/AvatarRewardBorder";
import OnlinePlayersModal from "../components/OnlinePlayersModal";
import MenuIcon from "../components/MenuIcon";
import HubProgressRing from "../components/HubProgressRing";
import NextAchievementCard from "../components/NextAchievementCard";
import PlayerStatisticsPanel from "../components/PlayerStatisticsPanel";
import RewardClaimBurst from "../components/RewardClaimBurst";
import RunsPill from "../gameplayPresentation/RunsEffect/RunsPill";
import {
  flameSeedsFromPalette,
  paletteFromAccent,
} from "../gameplayPresentation/RunsEffect/constants";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { useLayoutInsets } from "../hooks/useLayoutInsets";
import { useVisualViewportSize } from "../hooks/useVisualViewportSize";
import { useClientBuildLabel } from "../hooks/useClientBuildLabel";
import { gameTitleFaceStyle } from "../utils/gameTitleFont";
import { onFeltTextStyle } from "../utils/onFeltTypography";
import { useAppTheme } from "../context/ThemeContext";
import { useDecorativeMotion } from "../hooks/useDecorativeMotion";
import { playerInitials } from "../utils/playerDisplay";
import { hexToRgba } from "../utils/colorTheory";
import { strings } from "../strings";
import { useGameTerminology } from "../hooks/useGameTerminology";
import {
  getPlayerStats,
  formatAchievementPrestige,
  type PlayerStats,
  type AchievementDef,
} from "../services/playerStats";
import { levelProgressFromXp } from "../services/playerLevel";
import { selectHubGoals, type HubGoal } from "../services/hubGoals";
import {
  selectNextAchievement,
  type NextAchievement,
} from "../services/nextAchievement";
import {
  formatUnlockAge,
  getMostRecentUnlock,
  syncUnlockSnapshot,
} from "../services/unlockEvents";
import {
  claimDailyChallengeIfReady,
  dailyChallengeProgress,
  loadDailyChallengeState,
  markDailyChallengeCompleteIfReady,
  type DailyChallengeDef,
  type DailyChallengeState,
} from "../services/dailyChallenge";
import {
  claimDailyLoginIfReady,
  DAILY_LOGIN_XP,
  loadDailyLoginState,
  type DailyLoginState,
} from "../services/dailyLoginReward";
import { usePlayerAvatarBorder } from "../hooks/usePlayerAvatarBorder";
import {
  RARITY_COLOR,
  RARITY_LABEL,
  rarityForAchievementId,
} from "../services/achievementRarity";
import {
  readDisplayTitleTrackId,
  displayedTitleForStats,
} from "../services/titlePreferences";
import { triggerHaptic } from "../utils/haptics";
import type { OnlinePlayer } from "../services/onlinePresence";
import {
  addFriend,
  formatOnlineAgo,
  readFriends,
  recordFriendsSeen,
  type FriendProfile,
} from "../services/friends";
import HubOnlinePlayPanel from "../components/HubOnlinePlayPanel";
import BottomBar, {
  BottomBarControls,
  BottomBarLeave,
  menuBottomReserve,
} from "../components/BottomBar";
import HubResumeLobbyCard from "../components/HubResumeLobbyCard";
import { useHubRoomDiscovery } from "../hooks/useHubRoomDiscovery";
import {
  displayTextError,
  validateDisplayText,
} from "../utils/profanityFilter";
import {
  isBotPublicRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
} from "../utils/roomCode";

import {
  readPracticePlayerCount,
  writePracticePlayerCount,
  PRACTICE_DEFAULT_PLAYERS,
  PRACTICE_MAX_PLAYERS,
  PRACTICE_MIN_PLAYERS,
} from "../services/practicePreferences";
import type { LobbySession } from "../services/lobbySession";

const SLIDE_MS = 300;
const AVATAR_SIZE = 88;
const RING_SIZE = 112;
const FRIENDS_WIDE_MIN = 900;
const PRACTICE_PICKER_ITEM_WIDTH = 36;
const PRACTICE_PLAYER_COUNTS = Array.from(
  { length: PRACTICE_MAX_PLAYERS - PRACTICE_MIN_PLAYERS + 1 },
  (_, index) => PRACTICE_MIN_PLAYERS + index,
);

export type PlayerHubActions = {
  onPlay: (playerCount: number) => void;
  onHostOnlineGame: (playerName: string) => void;
  onJoinOnlineRoom: (roomId: string, playerName: string) => void;
  onSpectateOnlineRoom?: (roomId: string, playerName: string) => void;
  onOpenAchievements: () => void;
  onOpenWhatsNew: () => void;
  onOpenSettings: () => void;
  onOpenReadMe: () => void;
};

type Props = {
  displayName: string;
  currentPlayerId?: string | null;
  whatsNewUnread?: number;
  onlinePlayerCount?: number;
  onlinePlayers?: OnlinePlayer[];
  actions: PlayerHubActions;
  onNavigateSound?: () => void;
  style?: StyleProp<ViewStyle>;
  /** When true, reloads hub data (e.g. after returning to menu). */
  refreshKey?: number;
  /** Override displayed title — hub loads from title preferences when omitted. */
  playerTitle?: string | null;
  /** Saved lobby session — inline resume card below Play with friends. */
  pendingLobby?: LobbySession | null;
  onRejoinLobby?: () => void;
  onDismissLobby?: () => void;
  updateAvailable?: boolean;
  onOpenUpdate?: () => void;
};

export default function PlayerHub({
  displayName,
  currentPlayerId = null,
  whatsNewUnread = 0,
  onlinePlayerCount = 0,
  onlinePlayers = [],
  actions,
  onNavigateSound,
  style,
  refreshKey = 0,
  playerTitle = null,
  pendingLobby = null,
  onRejoinLobby,
  onDismissLobby,
  updateAvailable = false,
  onOpenUpdate,
}: Props) {
  const { colors } = useAppTheme();
  const wording = useGameTerminology();
  const motion = useDecorativeMotion();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useLayoutInsets();
  const { width, height } = useVisualViewportSize();
  const contentMaxWidth = Math.min(520, Math.max(300, width - 40));
  const showFriendsPlaceholder = width >= FRIENDS_WIDE_MIN;
  const versionLabel = useClientBuildLabel();

  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [goals, setGoals] = useState<HubGoal[]>([]);
  const [nextAch, setNextAch] = useState<NextAchievement | null>(null);
  const border = usePlayerAvatarBorder();
  const [recent, setRecent] = useState<{
    def: AchievementDef;
    age: string;
    prestige: number;
  } | null>(null);
  const [dailyDef, setDailyDef] = useState<DailyChallengeDef | null>(null);
  const [dailyState, setDailyState] = useState<DailyChallengeState | null>(null);
  const [loginState, setLoginState] = useState<DailyLoginState | null>(null);
  const [displayedTitle, setDisplayedTitle] = useState<string | null>(null);
  const [onlinePlayersOpen, setOnlinePlayersOpen] = useState(false);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [onlinePlayOpen, setOnlinePlayOpen] = useState(false);
  const [slideStageHeight, setSlideStageHeight] = useState(0);
  const slideProgress = useRef(new Animated.Value(0)).current;
  const [practicePlayerCount, setPracticePlayerCount] = useState(
    PRACTICE_DEFAULT_PLAYERS,
  );
  const practicePickerRef = useRef<ScrollView>(null);
  const practicePlayerCountRef = useRef(practicePlayerCount);
  const practicePersistedCountRef = useRef<number | null>(null);
  const practiceMomentumActiveRef = useRef(false);
  const practiceDragActiveRef = useRef(false);
  const practiceSnappedIndexRef = useRef(
    Math.max(0, PRACTICE_PLAYER_COUNTS.indexOf(practicePlayerCount)),
  );
  const wheelDeltaRef = useRef(0);
  const ringPulse = useRef(new Animated.Value(1)).current;
  const xpPulse = useRef(new Animated.Value(1)).current;
  const pendingLoginClaimRef = useRef<{ state: DailyLoginState } | null>(null);
  const pendingDailyClaimRef = useRef<{ state: DailyChallengeState } | null>(
    null,
  );
  const { display: displayXp, animateTo: animateXpTo } = useAnimatedNumber(
    stats?.xp ?? 0,
  );
  const onlineBottomReserve = onlinePlayOpen
    ? menuBottomReserve(insets.bottom || 0, height)
    : 0;

  useEffect(() => {
    if (!motion) {
      ringPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, {
          toValue: 1.035,
          duration: 1800,
          useNativeDriver: true,
        }),
        Animated.timing(ringPulse, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ringPulse, motion]);

  const reload = useCallback(async () => {
    const s = await getPlayerStats();
    const trackId = await readDisplayTitleTrackId();
    await syncUnlockSnapshot(s);
    setStats(s);
    setDisplayedTitle(
      playerTitle ?? displayedTitleForStats(s, trackId) ?? null,
    );
    const next = selectNextAchievement(s);
    setNextAch(next);
    setGoals(selectHubGoals(s, 3, next?.def.id));
    const recentUnlock = await getMostRecentUnlock();
    if (recentUnlock) {
      setRecent({
        def: recentUnlock.def,
        age: formatUnlockAge(recentUnlock.unlockedAt),
        prestige: recentUnlock.prestige,
      });
    } else {
      setRecent(null);
    }
    const practiceCount = await readPracticePlayerCount();
    practicePersistedCountRef.current = practiceCount;
    setPracticePlayerCount(practiceCount);
    const daily = await loadDailyChallengeState(s);
    // Mark complete for UI, but never auto-grant XP — player taps to claim.
    const marked = await markDailyChallengeCompleteIfReady(
      daily.def,
      daily.state,
      s,
    );
    setDailyDef(daily.def);
    setDailyState(marked);
    const login = await loadDailyLoginState();
    setLoginState(login);
  }, [playerTitle]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  useEffect(() => {
    void readFriends().then(setFriends);
  }, [refreshKey]);

  useEffect(() => {
    if (onlinePlayers.length === 0) return;
    void recordFriendsSeen(onlinePlayers.map((player) => player.id)).then(setFriends);
  }, [onlinePlayers]);

  const run = (fn: () => void) => {
    onNavigateSound?.();
    triggerHaptic("light");
    fn();
  };

  const selectPracticePlayerCount = (count: number, persist = false) => {
    if (count !== practicePlayerCountRef.current) {
      practicePlayerCountRef.current = count;
      triggerHaptic("light");
      setPracticePlayerCount(count);
    }
    if (persist && practicePersistedCountRef.current !== count) {
      practicePersistedCountRef.current = count;
      void writePracticePlayerCount(count);
    }
  };

  const selectPracticeCountAtOffset = (
    offset: number,
    animated = false,
    forceScroll = false,
  ): number | null => {
    const countIndex = Math.max(
      0,
      Math.min(
        PRACTICE_PLAYER_COUNTS.length - 1,
        Math.round(offset / PRACTICE_PICKER_ITEM_WIDTH),
      ),
    );
    const count = PRACTICE_PLAYER_COUNTS[countIndex];
    if (count == null) return null;
    if (countIndex !== practiceSnappedIndexRef.current) {
      practiceSnappedIndexRef.current = countIndex;
      selectPracticePlayerCount(count);
    }
    const snappedOffset = countIndex * PRACTICE_PICKER_ITEM_WIDTH;
    if (
      animated &&
      (forceScroll || Math.abs(offset - snappedOffset) > 0.5) &&
      !practiceDragActiveRef.current
    ) {
      practicePickerRef.current?.scrollTo({
        x: snappedOffset,
        animated: true,
      });
    }
    return countIndex;
  };

  const selectPracticeCountFromTap = (count: number) => {
    const countIndex = PRACTICE_PLAYER_COUNTS.indexOf(count);
    if (countIndex < 0) return;
    practiceSnappedIndexRef.current = countIndex;
    selectPracticePlayerCount(count, true);
    practicePickerRef.current?.scrollTo({
      x: countIndex * PRACTICE_PICKER_ITEM_WIDTH,
      animated: false,
    });
  };

  const persistPracticeCountAtIndex = (countIndex: number | null) => {
    if (countIndex == null) return;
    const count = PRACTICE_PLAYER_COUNTS[countIndex];
    if (count == null) return;
    selectPracticePlayerCount(count, true);
  };

  const practicePickerHandlersRef = useRef({
    selectPracticeCountAtOffset,
    persistPracticeCountAtIndex,
  });
  practicePickerHandlersRef.current = {
    selectPracticeCountAtOffset,
    persistPracticeCountAtIndex,
  };

  useEffect(() => {
    practicePlayerCountRef.current = practicePlayerCount;
    const countIndex = PRACTICE_PLAYER_COUNTS.indexOf(practicePlayerCount);
    if (
      countIndex >= 0 &&
      practiceSnappedIndexRef.current !== countIndex
    ) {
      practiceSnappedIndexRef.current = countIndex;
      practicePickerRef.current?.scrollTo({
        x: countIndex * PRACTICE_PICKER_ITEM_WIDTH,
        animated: true,
      });
    }
  }, [practicePlayerCount]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = practicePickerRef.current?.getScrollableNode?.() as
      | HTMLElement
      | undefined;
    if (!node) return;

    let drag: { startX: number; startOffset: number; moved: boolean } | null = null;
    let suppressClick = false;
    let clickTimer: ReturnType<typeof setTimeout> | undefined;

    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      drag = { startX: event.clientX, startOffset: node.scrollLeft, moved: false };
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!drag) return;
      const delta = event.clientX - drag.startX;
      if (!drag.moved && Math.abs(delta) < 4) return;
      drag.moved = true;
      event.preventDefault();
      node.scrollLeft = drag.startOffset - delta;
      practicePickerHandlersRef.current.selectPracticeCountAtOffset(node.scrollLeft);
    };
    const onMouseUp = () => {
      if (!drag) return;
      if (drag.moved) {
        suppressClick = true;
        const index = practicePickerHandlersRef.current.selectPracticeCountAtOffset(
          node.scrollLeft,
        );
        if (index != null) node.scrollLeft = index * PRACTICE_PICKER_ITEM_WIDTH;
        practicePickerHandlersRef.current.persistPracticeCountAtIndex(index);
        clickTimer = setTimeout(() => { suppressClick = false; }, 0);
      }
      drag = null;
    };
    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    };
    const onWheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;
      if (delta === 0) return;
      event.preventDefault();
      wheelDeltaRef.current += delta;
      if (Math.abs(wheelDeltaRef.current) < 24) return;

      const direction = wheelDeltaRef.current > 0 ? -1 : 1;
      wheelDeltaRef.current = 0;
      const currentIndex = PRACTICE_PLAYER_COUNTS.indexOf(
        practicePlayerCountRef.current,
      );
      const nextIndex = Math.max(
        0,
        Math.min(PRACTICE_PLAYER_COUNTS.length - 1, currentIndex + direction),
      );
      practicePickerHandlersRef.current.selectPracticeCountAtOffset(
        nextIndex * PRACTICE_PICKER_ITEM_WIDTH,
        true,
        true,
      );
    };

    node.addEventListener("mousedown", onMouseDown);
    node.addEventListener("click", onClickCapture, true);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("mousedown", onMouseDown);
      node.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      node.removeEventListener("wheel", onWheel);
      if (clickTimer) clearTimeout(clickTimer);
    };
  }, []);

  const {
    publicRooms,
    roomsLoaded,
    isSearching,
    error: onlineError,
    connectionStatus,
    refreshRooms,
    setError: setOnlineError,
  } = useHubRoomDiscovery({ enabled: true });
  const serverHealthColor =
    connectionStatus === "connected"
      ? "#52D273"
      : "#D66B6B";
  const onlinePresenceColor =
    onlinePlayerCount >= 20
      ? "#E8704F"
      : onlinePlayerCount >= 8
        ? "#F0A94B"
        : onlinePlayerCount >= 3
          ? "#55BEE8"
          : "#52D273";
  const onlinePresencePalette = useMemo(
    () => paletteFromAccent(onlinePresenceColor),
    [onlinePresenceColor],
  );

  const openOnlinePlay = () => {
    if (onlinePlayOpen) return;
    onNavigateSound?.();
    triggerHaptic("medium");
    setOnlinePlayOpen(true);
    Animated.timing(slideProgress, {
      toValue: 1,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const closeOnlinePlay = () => {
    if (!onlinePlayOpen) return;
    onNavigateSound?.();
    triggerHaptic("light");
    Animated.timing(slideProgress, {
      toValue: 0,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setOnlinePlayOpen(false);
    });
  };

  const requireOnlineName = (): boolean => {
    const name = displayName.trim();
    if (!name) {
      setOnlineError("Set your name in Settings first.");
      return false;
    }
    const check = validateDisplayText(name, "Player name");
    const err = displayTextError(check);
    if (err) {
      setOnlineError(err);
      return false;
    }
    return true;
  };

  const handleJoinOnlineRoom = (roomId: string) => {
    if (!requireOnlineName()) return;
    triggerHaptic("medium");
    setOnlineError(null);
    actions.onJoinOnlineRoom(roomId, displayName.trim());
  };

  const handleSpectateOnlineRoom = (roomId: string) => {
    if (!requireOnlineName()) return;
    if (!actions.onSpectateOnlineRoom) return;
    triggerHaptic("medium");
    setOnlineError(null);
    actions.onSpectateOnlineRoom(roomId, displayName.trim());
  };

  const handleHostOnlineGame = () => {
    if (!requireOnlineName()) return;
    if (connectionStatus !== "connected") {
      setOnlineError("Connect to the server before hosting.");
      return;
    }
    triggerHaptic("medium");
    setOnlineError(null);
    actions.onHostOnlineGame(displayName.trim());
  };

  const handleJoinWithCode = (code: string) => {
    const normalized = normalizeRoomCode(code);
    if (!normalized) {
      setOnlineError("Enter a room code from your host.");
      return;
    }
    if (!isValidRoomCode(normalized)) {
      setOnlineError("Room codes are 4–8 letters and numbers.");
      return;
    }
    if (isBotPublicRoomCode(normalized)) {
      const botRoom = publicRooms.find(
        (room) => room.roomId === normalized && room.onDemandBotTable,
      );
      if (!botRoom) {
        setOnlineError(
          "No public games available right now. Host a game or try again later.",
        );
        return;
      }
      if (botRoom.inGame && actions.onSpectateOnlineRoom) {
        handleSpectateOnlineRoom(normalized);
        return;
      }
    }
    handleJoinOnlineRoom(normalized);
  };

  const localSlideX = slideProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -contentMaxWidth],
  });
  const onlineSlideX = slideProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [contentMaxWidth, 0],
  });

  const refreshStatsAfterXpGrant = useCallback(
    async (targetXp: number) => {
      animateXpTo(targetXp);
      Animated.sequence([
        Animated.timing(xpPulse, {
          toValue: 1.14,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(xpPulse, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      const refreshed = await getPlayerStats();
      setStats(refreshed);
      const nextRefreshed = selectNextAchievement(refreshed);
      setNextAch(nextRefreshed);
      setGoals(selectHubGoals(refreshed, 3, nextRefreshed?.def.id));
    },
    [animateXpTo, xpPulse],
  );

  const claimDailyReward = useCallback(async (): Promise<number> => {
    if (!dailyDef || !dailyState || !stats || dailyState.rewardClaimed) {
      return 0;
    }
    const progress = dailyChallengeProgress(dailyDef, dailyState, stats);
    if (!progress.done) return 0;

    triggerHaptic("medium");
    const claimed = await claimDailyChallengeIfReady(
      dailyDef,
      dailyState,
      stats,
    );
    pendingDailyClaimRef.current = { state: claimed.state };
    return claimed.grantedXp;
  }, [dailyDef, dailyState, stats]);

  const onDailyBurstComplete = useCallback(
    async (grantedXp: number) => {
      if (pendingDailyClaimRef.current) {
        setDailyState(pendingDailyClaimRef.current.state);
        pendingDailyClaimRef.current = null;
      }
      if (grantedXp > 0) {
        const refreshed = await getPlayerStats();
        await refreshStatsAfterXpGrant(refreshed.xp);
      }
    },
    [refreshStatsAfterXpGrant],
  );

  const claimLoginReward = useCallback(async (): Promise<number> => {
    if (!loginState || loginState.claimed) {
      return 0;
    }

    triggerHaptic("medium");
    const claimed = await claimDailyLoginIfReady(loginState);
    pendingLoginClaimRef.current = { state: claimed.state };
    return claimed.grantedXp;
  }, [loginState]);

  const onLoginBurstComplete = useCallback(
    async (grantedXp: number) => {
      if (pendingLoginClaimRef.current) {
        setLoginState(pendingLoginClaimRef.current.state);
        pendingLoginClaimRef.current = null;
      }
      if (grantedXp > 0) {
        const refreshed = await getPlayerStats();
        await refreshStatsAfterXpGrant(refreshed.xp);
      }
    },
    [refreshStatsAfterXpGrant],
  );

  const displayLevel = levelProgressFromXp(displayXp);
  /** Cold open: no rounds yet — answer what/why/start before empty meta chrome. */
  const statsReady = stats !== null;
  const hasPlayed = (stats?.roundsPlayed ?? 0) > 0;
  const isDay0 = statsReady && !hasPlayed;
  const dailyProgress =
    dailyDef && dailyState && stats
      ? dailyChallengeProgress(dailyDef, dailyState, stats)
      : null;
  const dailyDone = !!dailyProgress?.done;
  const canClaimDaily =
    dailyDone && !!dailyDef && !!dailyState && !dailyState.rewardClaimed;
  const canClaimLogin = !!loginState && !loginState.claimed;
  const recentRarity = recent
    ? rarityForAchievementId(recent.def.id)
    : null;
  const recentAccent = recentRarity
    ? RARITY_COLOR[recentRarity]
    : colors.accent;
  const onlineFriends = friends.map((friend) => {
    const online = onlinePlayers.find((player) => player.id === friend.id);
    return { ...friend, online };
  });

  const handleAddFriend = (player: OnlinePlayer) => {
    void addFriend(player, currentPlayerId).then(setFriends);
  };

  const identityPanel = (
    <BlurPanel intensity={54} style={[styles.card, styles.identityCard]}>
      <View style={styles.identityRow}>
        <Animated.View
          style={[
            styles.avatarStack,
            { transform: [{ scale: ringPulse }] },
          ]}
        >
          <HubProgressRing
            size={RING_SIZE}
            progress={displayLevel.fraction}
            strokeWidth={5}
            trackColor={hexToRgba(colors.accent, 0.2)}
            fillColor={colors.accent}
          >
            <View style={styles.avatarCore}>
              {border ? (
                <AvatarRewardBorder
                  design={border}
                  avatarSize={AVATAR_SIZE}
                />
              ) : null}
              <View
                style={[
                  styles.avatarInner,
                  !border && styles.avatarBare,
                ]}
              >
                <Text style={styles.avatarText}>
                  {playerInitials(displayName)}
                </Text>
              </View>
            </View>
          </HubProgressRing>
          <View style={styles.levelBadge}>
            <Text style={styles.levelBadgeText}>{displayLevel.level}</Text>
          </View>
        </Animated.View>

        <View style={styles.identityBody}>
          <Text style={styles.displayName} numberOfLines={1}>
            {displayName || "Player"}
          </Text>
          {(playerTitle ?? displayedTitle) ? (
            <Text style={styles.titleSlot} numberOfLines={1}>
              {wording(playerTitle ?? displayedTitle ?? "")}
            </Text>
          ) : null}
          <Text style={styles.identityMeta}>Level {displayLevel.level}</Text>
          <Animated.Text
            style={[
              styles.careerXp,
              { transform: [{ scale: xpPulse }] },
            ]}
          >
            {displayXp.toLocaleString()} XP
          </Animated.Text>
          <ProgressMeter
            progress={displayLevel.fraction}
            label="To next level"
            valueLabel={`${displayLevel.xpIntoLevel} / ${displayLevel.xpForLevel}`}
            style={{ marginTop: 8 }}
            prestige
          />
        </View>
      </View>
      <View style={styles.identityActions}>
        <View style={styles.identityActionItem}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => run(actions.onOpenReadMe)}
            accessibilityRole="button"
            accessibilityLabel="Open game rules"
            style={styles.identityActionBtn}
          >
            <MenuIcon name="bookOpen" size={25} color={colors.accent} />
          </TouchableOpacity>
          <Text style={styles.identityActionLabel}>Rules</Text>
        </View>
        <View style={styles.identityActionItem}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => run(actions.onOpenAchievements)}
            accessibilityRole="button"
            accessibilityLabel="Open achievements"
            style={styles.identityActionBtn}
          >
            <MenuIcon name="trophy" size={27} color={colors.accent} />
            <View style={styles.titleEmblem}>
              <Text style={[styles.titleActionText, gameTitleFaceStyle()]}>T</Text>
            </View>
          </TouchableOpacity>
          <Text style={styles.identityActionLabel}>Achievements</Text>
        </View>
        <View style={styles.identityActionItem}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => run(actions.onOpenSettings)}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            style={styles.identityActionBtn}
          >
            <MenuIcon name="gear" size={25} color={colors.accent} />
          </TouchableOpacity>
          <Text style={styles.identityActionLabel}>Settings</Text>
        </View>
      </View>
    </BlurPanel>
  );

  const loginCard =
    canClaimLogin && loginState ? (
      <BlurPanel
        intensity={44}
        style={[
          styles.card,
          styles.utilityCard,
          styles.dailyClaimableCard,
        ]}
      >
        <View style={styles.dailyHeader}>
          <MenuIcon name="bolt" size={16} color={colors.accent} />
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
            Daily Bonus
          </Text>
          <Text style={styles.rewardInline}>+{DAILY_LOGIN_XP} XP</Text>
        </View>
        <Text style={styles.goalTitle}>Welcome back</Text>
        <Text style={styles.goalSub}>
          Tap to claim your free XP for today.
        </Text>
        <Text style={styles.rewardLine}>
          {`Tap to claim · +${DAILY_LOGIN_XP} XP`}
        </Text>
      </BlurPanel>
    ) : null;

  const dailyLoginPanel =
    loginCard == null ? null : (
      <RewardClaimBurst
        onClaim={claimLoginReward}
        onBurstComplete={(grantedXp) => {
          void onLoginBurstComplete(grantedXp);
        }}
        accessibilityLabel={`Claim daily login bonus, ${DAILY_LOGIN_XP} XP`}
      >
        {loginCard}
      </RewardClaimBurst>
    );

  const dailyCard =
    hasPlayed &&
    dailyDef &&
    dailyProgress &&
    dailyState &&
    !dailyState.rewardClaimed ? (
      <BlurPanel
        intensity={44}
        style={[
          styles.card,
          styles.utilityCard,
          dailyDone && styles.dailyDoneCard,
          canClaimDaily && styles.dailyClaimableCard,
        ]}
      >
        <View style={styles.dailyHeader}>
          <MenuIcon name="calendar" size={16} color={colors.accent} />
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
            Daily Challenge
          </Text>
          <Text style={styles.rewardInline}>+{dailyDef.rewardXp} XP</Text>
        </View>
        <Text style={styles.goalTitle}>{dailyDef.title}</Text>
        <Text style={styles.goalSub}>{wording(dailyDef.description)}</Text>
        <ProgressMeter
          progress={dailyProgress.fraction}
          valueLabel={`${dailyProgress.current} / ${dailyProgress.target}`}
          style={{ marginTop: 10 }}
          animated
          fillColor={dailyDone ? colors.accent : undefined}
        />
        {dailyDone ? (
          <Text style={styles.rewardLine}>
            {`Tap to claim · +${dailyDef.rewardXp} XP`}
          </Text>
        ) : null}
      </BlurPanel>
    ) : null;

  const dailyChallengePanel =
    dailyCard == null ? null : canClaimDaily && dailyDef ? (
      <RewardClaimBurst
        onClaim={claimDailyReward}
        onBurstComplete={(grantedXp) => {
          void onDailyBurstComplete(grantedXp);
        }}
        accessibilityLabel={`Claim daily challenge reward, ${dailyDef.rewardXp} XP`}
      >
        {dailyCard}
      </RewardClaimBurst>
    ) : (
      dailyCard
    );

  return (
    <ScreenContainer ignoreHeaderOffset style={[{ flex: 1 }, style]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            // Centered hub — top pad clears status bar; bottom is breathing room only.
            minHeight: height,
            paddingTop: insets.top + 12,
            paddingBottom: 12 + onlineBottomReserve,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth }]}>
          <Text style={[styles.brandTitle, gameTitleFaceStyle()]}>
            {wording(strings.menu.title)}
          </Text>
          <Text style={styles.brandSubtitle}>{wording(strings.menu.subtitle)}</Text>
          {/* Tagline hidden per request — keep available for future copy.
          <Text style={styles.brandPitch}>
            Race to empty your hand. Finish first and become President.
          </Text>
          */}

          {statsReady ? identityPanel : null}

          {updateAvailable && onOpenUpdate ? (
            <TouchableOpacity
              style={styles.updateAvailableButton}
              onPress={() => run(onOpenUpdate)}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Update available"
            >
              <MenuIcon name="plus" size={16} color={colors.accent} />
              <Text style={styles.updateAvailableText}>Update available</Text>
            </TouchableOpacity>
          ) : null}

          <View
            style={[
              styles.slideStage,
              slideStageHeight > 0 ? { minHeight: slideStageHeight } : null,
            ]}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              if (h > slideStageHeight) setSlideStageHeight(h);
            }}
          >
            <Animated.View
              style={[
                styles.slidePanel,
                { transform: [{ translateX: localSlideX }] },
              ]}
              pointerEvents={onlinePlayOpen ? "none" : "auto"}
            >
              <View style={styles.contentSlideInner}>
          {/* Play — primary actions sit high, right under the pitch */}
          <View style={styles.playHero}>
            <View style={styles.playActionRow}>
              <View style={styles.playActionColumn}>
                <View style={styles.playButtonShell}>
                  <AppButton
                    label="Quick Play"
                    icon="robot"
                    variant="primary"
                    onPress={() => run(() => actions.onPlay(practicePlayerCount))}
                    accessibilityLabel={`Quick Play against ${practicePlayerCount} bot players`}
                    style={[
                      styles.primaryPlayButton,
                      styles.primaryPlayButtonInShell,
                      styles.localPlayButton,
                    ]}
                    textStyle={[
                      styles.primaryPlayButtonText,
                      styles.localPlayButtonText,
                    ]}
                  />
                </View>
                <View style={styles.practicePickerRow}>
                  <View style={styles.practicePickerViewport}>
                    <ScrollView
                      ref={practicePickerRef}
                      style={styles.practicePicker}
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      snapToOffsets={PRACTICE_PLAYER_COUNTS.map(
                        (_, index) => index * PRACTICE_PICKER_ITEM_WIDTH,
                      )}
                      snapToAlignment="start"
                      decelerationRate="fast"
                      contentContainerStyle={styles.practicePickerContent}
                      scrollEventThrottle={16}
                      onScroll={(event) => {
                        selectPracticeCountAtOffset(
                          event.nativeEvent.contentOffset.x,
                        );
                      }}
                      onScrollBeginDrag={() => {
                        practiceDragActiveRef.current = true;
                        practiceMomentumActiveRef.current = false;
                      }}
                      onScrollEndDrag={(event) => {
                        practiceDragActiveRef.current = false;
                        const countIndex = selectPracticeCountAtOffset(
                          event.nativeEvent.contentOffset.x,
                          true,
                        );
                        const velocityX = Math.abs(
                          event.nativeEvent.velocity?.x ?? 0,
                        );
                        if (velocityX < 0.05) {
                          persistPracticeCountAtIndex(countIndex);
                          practiceMomentumActiveRef.current = false;
                        }
                      }}
                      onMomentumScrollBegin={() => {
                        practiceMomentumActiveRef.current = true;
                      }}
                      onMomentumScrollEnd={(event) => {
                        const countIndex = selectPracticeCountAtOffset(
                          event.nativeEvent.contentOffset.x,
                          true,
                        );
                        practiceMomentumActiveRef.current = false;
                        if (!practiceDragActiveRef.current) {
                          persistPracticeCountAtIndex(countIndex);
                        }
                      }}
                      accessibilityRole="adjustable"
                      accessibilityLabel={`AI player count: ${practicePlayerCount}. Swipe to change.`}
                    >
                      <View style={styles.practicePickerSpacer} />
                      {PRACTICE_PLAYER_COUNTS.map((count) => (
                        <TouchableOpacity
                          key={count}
                          style={styles.practicePickerItem}
                          onPress={() => selectPracticeCountFromTap(count)}
                          activeOpacity={0.72}
                          accessibilityRole="button"
                          accessibilityState={{ selected: count === practicePlayerCount }}
                          accessibilityLabel={`${count} players`}
                        >
                          <Text
                            style={[
                              styles.practiceCountText,
                              count === practicePlayerCount &&
                                styles.practiceCountTextSelected,
                              Math.abs(count - practicePlayerCount) === 1 &&
                                styles.practiceCountTextAdjacent,
                            ]}
                          >
                            {count}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      <View style={styles.practicePickerSpacer} />
                    </ScrollView>
                  </View>
                </View>
              </View>
              <View style={styles.playActionColumn}>
                <View style={styles.onlineButtonShell}>
                  <TouchableOpacity
                    onPress={() => run(openOnlinePlay)}
                    accessibilityLabel="Play online — join or invite to an online table"
                    style={[styles.primaryPlayButton, styles.onlinePlayButton]}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                  >
                    <View style={styles.onlineButtonContent}>
                      <View
                        style={[
                          styles.serverHealthDot,
                          { backgroundColor: serverHealthColor },
                        ]}
                      />
                      <Text
                        style={[
                          styles.primaryPlayButtonText,
                          styles.onlinePlayButtonText,
                        ]}
                      >
                        Play Online
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
                {onlinePlayerCount > 0 ? (
                  <TouchableOpacity
                    style={styles.onlineHintBtn}
                    onPress={() => {
                      triggerHaptic("light");
                      setOnlinePlayersOpen(true);
                    }}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`${onlinePlayerCount} player${
                      onlinePlayerCount === 1 ? "" : "s"
                    } online`}
                  >
                    <RunsPill
                      label={`${onlinePlayerCount} online`}
                      active
                      palette={onlinePresencePalette}
                      flameSeeds={flameSeedsFromPalette(onlinePresencePalette)}
                      showGlow={false}
                      showFlames
                      maxFlameHeight={14}
                      emberSpread="around"
                      containFlames
                      pillStyle={styles.onlinePresencePill}
                      textStyle={[
                        styles.onlinePresencePillText,
                        { color: onlinePresenceColor },
                      ]}
                    />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
            {isDay0 ? (
              <Text style={styles.playHelper}>
                Be first to empty your hand. Practice against AI.
              </Text>
            ) : null}
            {pendingLobby && onRejoinLobby && onDismissLobby ? (
              <HubResumeLobbyCard
                session={pendingLobby}
                onRejoin={() => {
                  triggerHaptic("medium");
                  onRejoinLobby();
                }}
                onDismiss={() => {
                  triggerHaptic("light");
                  onDismissLobby();
                }}
              />
            ) : null}
          </View>

          <AddToHomeScreenBanner />

          {isDay0 ? (
            <Text style={styles.day0Nudge}>
              Play a round to start tracking XP and unlocks.
            </Text>
          ) : null}

          {/* Daily login bonus — tap to claim; resets at UTC midnight */}
          {dailyLoginPanel}

          {/* Daily Challenge — time-sensitive (after first play); XP on tap */}
          {dailyChallengePanel}

          {/* Next Achievement — short-term chase */}
          {hasPlayed && nextAch ? (
            <NextAchievementCard
              next={nextAch}
              onPress={() => run(actions.onOpenAchievements)}
            />
          ) : null}

          {/* Recent Unlock — celebration when fresh */}
          {hasPlayed && recent && recentRarity ? (
            <TouchableOpacity
              activeOpacity={0.88}
              accessibilityRole="button"
              onPress={() => run(actions.onOpenAchievements)}
            >
              <BlurPanel
                intensity={44}
                style={[
                  styles.card,
                  styles.utilityCard,
                  { borderColor: hexToRgba(recentAccent, 0.32) },
                ]}
              >
                <View style={styles.recentHeader}>
                  <Text style={styles.recentEyebrow}>
                    {recent.prestige > 1 ? "Recent Prestige" : "Recent Unlock"}
                  </Text>
                  <View
                    style={[
                      styles.rarityPill,
                      {
                        backgroundColor: hexToRgba(recentAccent, 0.18),
                        borderColor: hexToRgba(recentAccent, 0.4),
                      },
                    ]}
                  >
                    <Text
                      style={[styles.rarityPillText, { color: recentAccent }]}
                    >
                      {RARITY_LABEL[recentRarity]}
                    </Text>
                  </View>
                </View>
                <View style={styles.unlockRow}>
                  <Text style={styles.unlockEmoji}>{recent.def.emoji}</Text>
                  <View style={styles.unlockBody}>
                    <Text style={[styles.unlockTitle, { color: recentAccent }]}>
                      {wording(recent.def.title)}
                      {recent.prestige > 1
                        ? ` · ${formatAchievementPrestige(recent.prestige)}`
                        : ""}
                    </Text>
                    <Text style={styles.goalSub} numberOfLines={2}>
                      {wording(recent.def.description)}
                    </Text>
                    <Text style={styles.unlockAge}>
                      {recent.prestige > 1 ? "Prestiged" : "Unlocked"}{" "}
                      {recent.age}
                    </Text>
                  </View>
                </View>
              </BlurPanel>
            </TouchableOpacity>
          ) : null}

          {/* Continue Your Journey — longer-arc goals */}
          {hasPlayed && goals.length > 0 ? (
            <BlurPanel
              intensity={52}
              style={[
                styles.card,
                styles.utilityCard,
                styles.journeyCard,
                { borderColor: hexToRgba(colors.accent, 0.38) },
              ]}
            >
              <Text style={styles.sectionTitle}>Continue Your Journey</Text>
              <View style={styles.goalStack}>
                {goals.map((g) => {
                  const goalAccent = g.achievementId
                    ? RARITY_COLOR[rarityForAchievementId(g.achievementId)]
                    : colors.accent;
                  return (
                    <TouchableOpacity
                      key={g.id}
                      activeOpacity={0.88}
                      accessibilityRole="button"
                      onPress={() => run(actions.onOpenAchievements)}
                      style={[
                        styles.journeyGoal,
                        {
                          backgroundColor: hexToRgba(goalAccent, 0.08),
                          borderColor: hexToRgba(goalAccent, 0.3),
                        },
                      ]}
                    >
                      <View style={styles.journeyGoalHeader}>
                        <Text
                          style={[styles.journeyEyebrow, { color: goalAccent }]}
                        >
                          {g.kind === "achievement" && g.nextPrestige
                            ? `Next Prestige ${formatAchievementPrestige(g.nextPrestige)}`
                            : "Next Level"}
                        </Text>
                        <Text style={styles.journeyProgress}>
                          {g.current} / {g.target}
                        </Text>
                      </View>
                      <Text style={styles.goalTitle}>{wording(g.title)}</Text>
                      <ProgressMeter
                        progress={g.fraction}
                        height={7}
                        fillColor={goalAccent}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </BlurPanel>
          ) : null}

          {friends.length > 0 ? (
            <BlurPanel
              intensity={40}
              style={[styles.card, styles.utilityCard, styles.friendsCard]}
            >
              <Text style={styles.sectionTitle}>Friends</Text>
              <View style={styles.friendList}>
                {onlineFriends.map((friend) => (
                  <View key={friend.id} style={styles.friendRow}>
                    <View style={styles.friendPresenceDot} />
                    <Text style={styles.friendName} numberOfLines={1}>
                      {friend.online?.displayName ?? friend.displayName}
                    </Text>
                    <Text style={styles.friendStatus} numberOfLines={1}>
                      {friend.online?.lobbyName
                        ? `In ${friend.online.lobbyName}`
                        : friend.online
                          ? "Online"
                          : formatOnlineAgo(friend.lastSeenAt)}
                    </Text>
                  </View>
                ))}
              </View>
            </BlurPanel>
          ) : null}

          {/* Full statistics */}
          <PlayerStatisticsPanel
            stats={stats}
            style={[styles.card, styles.utilityCard, styles.statisticsCard]}
            intensity={44}
            overflowVisible
          />


          {/* What's New */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => run(actions.onOpenWhatsNew)}
          >
            <BlurPanel intensity={44} style={[styles.card, styles.utilityCard]}>
              <View style={styles.whatsNewRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>What&apos;s New</Text>
                  <Text style={styles.goalTitle}>
                    {whatsNewUnread > 0
                      ? `${whatsNewUnread} new update${whatsNewUnread === 1 ? "" : "s"}`
                      : "Catch up on recent changes"}
                  </Text>
                </View>
                {whatsNewUnread > 0 ? (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadPillText}>{whatsNewUnread}</Text>
                  </View>
                ) : (
                  <MenuIcon name="list" size={18} color={colors.accent} />
                )}
              </View>
            </BlurPanel>
          </TouchableOpacity>

          {/* Support — optional Ko-fi contributions */}
          <BlurPanel
            intensity={44}
            style={[styles.card, styles.utilityCard, styles.supportCard]}
          >
            <Text style={styles.sectionTitle}>Support</Text>
            <Text style={styles.supportBody}>{wording(strings.support.playerHubMessage)}</Text>
            <KofiButton style={styles.supportCta} />
          </BlurPanel>

          <Text style={styles.versionLabel}>{wording(versionLabel)}</Text>
              </View>
            </Animated.View>

            {onlinePlayOpen ? (
              <Animated.View
                style={[
                  styles.slidePanel,
                  styles.slidePanelOverlay,
                  { transform: [{ translateX: onlineSlideX }] },
                ]}
                pointerEvents="auto"
                onLayout={(e) => {
                  const h = e.nativeEvent.layout.height;
                  if (h > slideStageHeight) setSlideStageHeight(h);
                }}
              >
                <HubOnlinePlayPanel
                  playerName={displayName}
                  publicRooms={publicRooms}
                  roomsLoaded={roomsLoaded}
                  isSearching={isSearching}
                  connectionStatus={connectionStatus}
                  error={onlineError}
                  onRefresh={() => void refreshRooms()}
                  onHost={handleHostOnlineGame}
                  onJoinRoom={handleJoinOnlineRoom}
                  onJoinWithCode={handleJoinWithCode}
                  onSpectateRoom={
                    actions.onSpectateOnlineRoom
                      ? handleSpectateOnlineRoom
                      : undefined
                  }
                />
              </Animated.View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {onlinePlayOpen ? (
        <BottomBar>
          <BottomBarControls>
            <View style={{ width: contentMaxWidth, alignSelf: "center" }}>
              <BottomBarLeave
                onPress={closeOnlinePlay}
                label="Back"
                accessibilityLabel="Back to home"
              />
            </View>
          </BottomBarControls>
        </BottomBar>
      ) : null}

      <OnlinePlayersModal
        visible={onlinePlayersOpen}
        playerCount={onlinePlayerCount}
        players={onlinePlayers}
        currentPlayerId={currentPlayerId}
        friendIds={friends.map((friend) => friend.id)}
        onAddFriend={handleAddFriend}
        onClose={() => setOnlinePlayersOpen(false)}
      />
    </ScreenContainer>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>["colors"]) {
  const env = colors.environment;
  return StyleSheet.create({
    scroll: { flex: 1 },
    scrollContent: {
      flexGrow: 1,
      alignItems: "center",
      paddingHorizontal: 20,
    },
    content: { width: "100%", gap: 16 },
    slideStage: {
      width: "100%",
      overflow: "hidden",
    },
    slidePanel: {
      width: "100%",
    },
    slidePanelOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
    },
    contentSlideInner: {
      width: "100%",
      gap: 16,
    },
    brandTitle: {
      fontSize: 40,
      fontWeight: "700",
      textAlign: "center",
      marginBottom: 0,
      ...onFeltTextStyle(colors.onFelt, "primary"),
    },
    brandSubtitle: {
      fontSize: 13,
      lineHeight: 16,
      textAlign: "center",
      letterSpacing: 1.2,
      marginTop: -25,
      marginBottom: 8,
      fontWeight: "600",
      ...onFeltTextStyle(colors.onFelt, "accent"),
    },
    brandPitch: {
      fontSize: 15,
      textAlign: "center",
      lineHeight: 21,
      fontWeight: "600",
      marginBottom: 10,
      paddingHorizontal: 8,
      ...onFeltTextStyle(colors.onFelt, "secondary"),
    },
    playHero: {
      gap: 10,
      marginTop: 2,
      marginBottom: 8,
    },
    updateAvailableButton: {
      alignSelf: "center",
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      minHeight: 38,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: hexToRgba(colors.accent, 0.14),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: hexToRgba(colors.accent, 0.34),
    },
    updateAvailableText: {
      color: colors.accent,
      fontSize: 13,
      fontWeight: "800",
    },
    playActionRow: {
      flexDirection: "row",
      gap: 10,
      alignItems: "flex-start",
    },
    playActionColumn: {
      flex: 1,
      minWidth: 0,
      gap: 0,
    },
    primaryPlayButton: {
      width: "100%",
      aspectRatio: 2,
      minHeight: 0,
      borderRadius: 100,
      paddingHorizontal: 5,
    },
    playButtonShell: {
      width: "95%",
      aspectRatio: 2,
    },
    primaryPlayButtonInShell: {
      width: "100%",
    },
    primaryPlayButtonText: {
      // Web keeps the original sizing; native needs a smaller size and a
      // line height above the font size so descenders (e.g. "y") aren't clipped.
      ...(Platform.OS === "web"
        ? { fontSize: 25, lineHeight: 22 }
        : { fontSize: 20, lineHeight: 28, includeFontPadding: false }),
      textAlign: "center",
    },
    localPlayButton: {
      backgroundColor: hexToRgba(colors.accent, colors.mode === "dark" ? 0.34 : 0.92),
      borderWidth: 1,
      borderColor: hexToRgba(colors.accent, colors.mode === "dark" ? 0.72 : 1),
      shadowColor: colors.accent,
      shadowOpacity: colors.mode === "dark" ? 0.28 : 0.16,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 5 },
      elevation: 5,
    },
    localPlayButtonText: {
      color: colors.textOnAccent,
      textShadowColor: hexToRgba("#000000", 0.2),
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
    onlineButtonShell: {
      width: "95%",
      aspectRatio: 2,
      position: "relative",
    },
    onlinePlayButton: {
      backgroundColor: colors.mode === "dark"
        ? hexToRgba(colors.textPrimary, 0.13)
        : colors.btnSecondaryBg,
      borderWidth: 1,
      borderColor: hexToRgba(colors.accent, colors.mode === "dark" ? 0.46 : 0.4),
      alignItems: "center",
      justifyContent: "center",
    },
    onlinePlayButtonText: {
      color: colors.textPrimary,
      fontWeight: "800",
      textShadowColor: hexToRgba("#000000", 0.2),
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
    onlineButtonContent: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
    },
    serverHealthDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      shadowOpacity: 0.5,
      shadowRadius: 5,
      shadowOffset: { width: 0, height: 0 },
    },
    playHelper: {
      fontSize: 13,
      textAlign: "center",
      fontWeight: "600",
      lineHeight: 18,
      marginTop: 10,
      marginBottom: 2,
      ...onFeltTextStyle(colors.onFelt, "secondary"),
    },
    day0Nudge: {
      fontSize: 13,
      textAlign: "center",
      fontWeight: "600",
      lineHeight: 18,
      ...onFeltTextStyle(colors.onFelt, "secondary"),
    },
    card: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: hexToRgba(
        colors.accent,
        colors.mode === "dark" ? 0.22 : 0.18,
      ),
      padding: 14,
      overflow: "hidden",
    },
    /** Quieter supporting panels — present without matching Play CTA weight. */
    utilityCard: {
      borderColor: hexToRgba(
        colors.textPrimary,
        colors.mode === "dark" ? 0.12 : 0.1,
      ),
    },
    statisticsCard: {
      overflow: "visible",
    },
    identityCard: {
      borderColor: hexToRgba(colors.accent, 0.34),
      ...(Platform.select({
        ios: {
          shadowColor: "#000",
          shadowOpacity: env.shadowOpacity * 0.7,
          shadowRadius: env.shadowSoftness,
          shadowOffset: { width: 0, height: 3 },
        },
        android: { elevation: 3 },
        default: {},
      }) as ViewStyle),
    },
    dailyDoneCard: {
      borderColor: hexToRgba(colors.accent, 0.42),
    },
    dailyClaimableCard: {
      borderColor: hexToRgba(colors.accent, 0.62),
    },
    friendsCard: {
      gap: 8,
    },
    friendList: { gap: 8 },
    friendRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    friendPresenceDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.accent,
    },
    friendName: {
      flex: 1,
      minWidth: 0,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: "700",
    },
    friendStatus: {
      color: colors.textTertiary,
      fontSize: 12,
      fontWeight: "600",
    },
    sectionTitle: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "700",
      letterSpacing: 0.2,
      marginBottom: 8,
    },
    identityRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
    },
    avatarStack: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarCore: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarInner: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      borderRadius: AVATAR_SIZE / 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: hexToRgba(colors.accent, 0.2),
    },
    avatarBare: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: hexToRgba(colors.accent, 0.45),
    },
    avatarText: {
      color: colors.accent,
      fontSize: 24,
      fontWeight: "800",
    },
    levelBadge: {
      position: "absolute",
      right: -2,
      bottom: -2,
      minWidth: 30,
      height: 24,
      paddingHorizontal: 7,
      borderRadius: 999,
      backgroundColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: hexToRgba(colors.textOnAccent, 0.35),
    },
    levelBadgeText: {
      color: colors.textOnAccent,
      fontSize: 12,
      fontWeight: "900",
    },
    identityBody: { flex: 1, minWidth: 0 },
    identityActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 12,
    },
    identityActionItem: {
      flex: 1,
      alignItems: "center",
      gap: 5,
    },
    displayName: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 22,
      fontWeight: "800",
    },
    identityActionBtn: {
      width: 64,
      height: 64,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 32,
      backgroundColor: hexToRgba(colors.accent, 0.14),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: hexToRgba(colors.accent, 0.3),
    },
    titleEmblem: {
      position: "absolute",
      top: 19,
      left: 23,
      width: 18,
      height: 19,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      backgroundColor: hexToRgba(colors.accent, 0.2),
    },
    titleActionText: {
      color: colors.accent,
      fontSize: 14,
      lineHeight: 16,
      fontWeight: "700",
    },
    identityActionLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "700",
    },
    titleSlot: {
      color: colors.textTertiary,
      fontSize: 13,
      fontWeight: "600",
      fontStyle: "italic",
      marginTop: 2,
    },
    identityMeta: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "700",
      marginTop: 2,
    },
    careerXp: {
      color: colors.accent,
      fontSize: 15,
      fontWeight: "800",
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    journeyCard: {
      padding: 16,
    },
    goalStack: { gap: 10 },
    journeyGoal: {
      gap: 8,
      padding: 12,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
    },
    journeyGoalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    journeyEyebrow: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.4,
      textTransform: "uppercase",
    },
    journeyProgress: {
      color: colors.textPrimary,
      fontSize: 12,
      fontWeight: "800",
      fontVariant: ["tabular-nums"],
    },
    goalTitle: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: "800",
      letterSpacing: 0.15,
    },
    goalSub: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "600",
      lineHeight: 17,
    },
    dailyHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 10,
    },
    rewardInline: {
      marginLeft: "auto",
      color: colors.accent,
      fontSize: 12,
      fontWeight: "700",
    },
    rewardLine: {
      marginTop: 8,
      color: colors.accent,
      fontSize: 12,
      fontWeight: "700",
    },
    friendsTease: {
      color: colors.textPrimary,
      fontSize: 16,
      fontWeight: "800",
      letterSpacing: 0.15,
      marginBottom: 4,
    },
    practicePickerRow: {
      width: "95%",
      alignSelf: "flex-start",
      height: 36,
      marginTop: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    practicePickerViewport: {
      width: PRACTICE_PICKER_ITEM_WIDTH * 3,
      height: 36,
      overflow: "hidden",
      position: "relative",
    },
    practicePicker: {
      flex: 1,
      minWidth: 0,
    },
    practicePickerContent: {
      alignItems: "center",
      width:
        PRACTICE_PICKER_ITEM_WIDTH * (PRACTICE_PLAYER_COUNTS.length + 2),
    },
    practicePickerSpacer: {
      width: PRACTICE_PICKER_ITEM_WIDTH,
    },
    practicePickerItem: {
      width: PRACTICE_PICKER_ITEM_WIDTH,
      alignItems: "center",
      justifyContent: "center",
    },
    practiceCountText: {
      textAlign: "center",
      color: colors.mode === "dark" ? colors.textTertiary : colors.onFelt.textPrimary,
      fontSize: 14,
      fontWeight: "700",
      opacity: 0.22,
      fontVariant: ["tabular-nums"],
    },
    practiceCountTextAdjacent: {
      color: colors.mode === "dark" ? colors.textSecondary : colors.onFelt.textPrimary,
      fontSize: 16,
      opacity: 0.58,
    },
    practiceCountTextSelected: {
      color: colors.mode === "dark" ? colors.accent : colors.onFelt.textPrimary,
      fontSize: 22,
      fontWeight: "900",
      opacity: 1,
    },
    onlineHintBtn: {
      alignSelf: "center",
      minHeight: 36,
      marginTop: 14,
      justifyContent: "center",
      paddingHorizontal: 8,
    },
    onlinePresencePill: {
      backgroundColor: "transparent",
      borderWidth: 0,
      paddingHorizontal: 0,
      paddingVertical: 0,
      borderRadius: 0,
      overflow: "visible",
    },
    onlinePresencePillText: {
      fontSize: 12,
      fontWeight: "800",
    },
    unlockRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
    },
    recentHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 12,
    },
    recentEyebrow: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "700",
      letterSpacing: 0.2,
    },
    rarityPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
    },
    rarityPillText: {
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.4,
    },
    unlockEmoji: { fontSize: 40, lineHeight: 48 },
    unlockBody: { flex: 1, minWidth: 0, gap: 3 },
    unlockTitle: {
      color: colors.accent,
      fontSize: 20,
      fontWeight: "800",
    },
    unlockAge: {
      marginTop: 4,
      color: colors.textTertiary,
      fontSize: 12,
      fontWeight: "700",
    },
    whatsNewRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    unreadPill: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 6,
      borderRadius: 999,
      backgroundColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    unreadPillText: {
      color: colors.textOnAccent,
      fontSize: 12,
      fontWeight: "800",
    },
    supportCard: {
      gap: 10,
      paddingVertical: 16,
      paddingHorizontal: 16,
    },
    supportBody: {
      fontSize: 13,
      fontWeight: "600",
      lineHeight: 18,
      ...onFeltTextStyle(colors.onFelt, "secondary"),
    },
    supportCta: {
      width: "100%",
      marginTop: 4,
    },
    versionLabel: {
      fontSize: 11,
      textAlign: "center",
      letterSpacing: 0.4,
      marginTop: 4,
      fontWeight: "500",
      ...onFeltTextStyle(colors.onFelt, "accent"),
    },
  });
}

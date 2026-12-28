"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  PLAY_ROUTES,
  cloneMockBootState,
  createPlayRouteState,
  mockBootState,
} from "@/app/lib/mock-state";
import {
  IS_FRIENDS_MODE_VISIBLE,
  IS_TOURNAMENT_MODE_VISIBLE,
} from "@/app/lib/features";
import { pickStableBotName } from "@/app/lib/bot-usernames";
import { Dice3D } from "@/app/components/dice-3d";
import {
  createPrivateRoom as createPrivateRoomRequest,
  ensureGuestSession,
  exitGame,
  fetchGameLevels,
  fetchMatchSnapshot,
  fetchPrivateRoomState,
  fetchWalletOverview,
  formatRoomIdLabel,
  getLaunchCloseUrl,
  getMatchEndNoteForRoom,
  isOperatorPlatformEnabled,
  isSessionExpiredError,
  OPERATOR_PLATFORM_ACCESS_MESSAGE,
  joinPrivateRoom as joinPrivateRoomRequest,
  joinOnlineMatch,
  leavePrivateRoom,
  leaveOnlineRoom,
  normalizeMatchSnapshot,
  normalizeWalletResponse,
  rememberMatchEndNote,
  rollMatchDice,
  startPrivateRoom as startPrivateRoomRequest,
  isInsufficientBalanceError,
  DEFAULT_ONLINE_ENTRY_FEE,
  subscribeOperatorGatewayLogs,
  submitMatchMove,
  toWebSocketUrl,
  transferPrivateRoomHost,
} from "@/app/lib/server-game";

const BOARD_PATH = [
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0],
];

const START_OFFSETS = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

const YARD_POSITIONS = {
  red: [
    [1, 1],
    [1, 4],
    [4, 1],
    [4, 4],
  ],
  green: [
    [1, 10],
    [1, 13],
    [4, 10],
    [4, 13],
  ],
  yellow: [
    [10, 10],
    [10, 13],
    [13, 10],
    [13, 13],
  ],
  blue: [
    [10, 1],
    [10, 4],
    [13, 1],
    [13, 4],
  ],
};

const HOME_LANES = {
  red: [
    [7, 1],
    [7, 2],
    [7, 3],
    [7, 4],
    [7, 5],
  ],
  green: [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
  ],
  yellow: [
    [7, 13],
    [7, 12],
    [7, 11],
    [7, 10],
    [7, 9],
  ],
  blue: [
    [13, 7],
    [12, 7],
    [11, 7],
    [10, 7],
    [9, 7],
  ],
};

const SAFE_STAR_ASSETS = {
  red: "/assets/star.png",
  green: "/assets/star.png",
  yellow: "/assets/star.png",
  blue: "/assets/star.png",
};

const TOKEN_GEM = {
  red: { light: "#ff5a5a", mid: "#e51414", dark: "#8f0000", glow: "#ff3b3b" },
  green: { light: "#3dff8a", mid: "#00c853", dark: "#006b22", glow: "#00e676" },
  yellow: { light: "#ffe566", mid: "#ffc107", dark: "#a87a00", glow: "#ffd54f" },
  blue: { light: "#5cbcff", mid: "#1e88e5", dark: "#004a9f", glow: "#42a5f5" },
};

function TokenPin({
  color = "blue",
  className = "",
  style,
  width = 100,
  height = 125,
  ...props
}) {
  const uid = useId().replace(/:/g, "");
  const gem = TOKEN_GEM[color] || TOKEN_GEM.blue;
  const bodyId = `token-body-${uid}`;
  const gemId = `token-gem-${uid}`;
  const glossId = `token-gloss-${uid}`;
  const shadowId = `token-shadow-${uid}`;

  return (
    <svg
      className={className}
      style={style}
      width={width}
      height={height}
      viewBox="0 0 100 125"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <linearGradient id={bodyId} x1="18" y1="8" x2="88" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9a9d9f" />
          <stop offset="0.18" stopColor="#f7f9fa" />
          <stop offset="0.45" stopColor="#e6e9ea" />
          <stop offset="0.72" stopColor="#b8bcbe" />
          <stop offset="1" stopColor="#6f7375" />
        </linearGradient>
        <radialGradient id={gemId} cx="38%" cy="30%" r="72%">
          <stop offset="0" stopColor={gem.light} />
          <stop offset="0.55" stopColor={gem.mid} />
          <stop offset="1" stopColor={gem.dark} />
        </radialGradient>
        <linearGradient id={glossId} x1="34" y1="18" x2="62" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter
          id={shadowId}
          x="-35%"
          y="-20%"
          width="170%"
          height="170%"
          colorInterpolationFilters="sRGB"
        >
          <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#000" floodOpacity="0.42" />
        </filter>
      </defs>
      <path
        d="M50 4C25 4 8 20 8 43C8 68 29 96 47 119C48.7 121.2 51.3 121.2 53 119C71 96 92 68 92 43C92 20 75 4 50 4Z"
        fill={`url(#${bodyId})`}
        stroke="#1a1a1a"
        strokeWidth="2.1"
        filter={`url(#${shadowId})`}
      />
      <path
        d="M50 10C30 10 15 23 15 42C15 58 28 80 42 100C46 106 54 106 58 100C72 80 85 58 85 42C85 23 70 10 50 10Z"
        fill="#ffffff"
        fillOpacity="0.14"
      />
      <circle
        cx="50"
        cy="42"
        r="24.5"
        fill={`url(#${gemId})`}
        stroke="#121212"
        strokeWidth="2"
      />
      <circle
        cx="50"
        cy="42"
        r="18.5"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.4"
      />
      <ellipse cx="41" cy="33" rx="9.5" ry="6.5" fill={`url(#${glossId})`} />
      <circle cx="58" cy="48" r="3.2" fill="#ffffff" fillOpacity="0.18" />
    </svg>
  );
}

const HOME_ASSETS = {
  red: "/assets/BoardRedHouse.png",
  green: "/assets/BoardGreenHouse.png",
  yellow: "/assets/BoardYellowHouse.png",
  blue: "/assets/BoardBlueHouse.png",
};

const BOARD_ARROWS = {
  "0-7": "/assets/BoardArrow.png",
  "7-0": "/assets/BoardArrow.png",
  "7-14": "/assets/BoardArrow.png",
  "14-7": "/assets/BoardArrow.png",
};

const START_CELLS = {
  "6-1": "red",
  "1-8": "green",
  "8-13": "yellow",
  "13-6": "blue",
};

const STAR_SAFE_CELLS = {
  "2-6": "green",
  "6-12": "yellow",
  "12-8": "blue",
  "8-2": "red",
};

const BOARD_PATH_INDEX = new Map(
  BOARD_PATH.map(([row, col], index) => [`${row}-${col}`, index]),
);

const HOME_LANE_LOOKUP = new Map(
  Object.entries(HOME_LANES).flatMap(([color, cells]) =>
    cells.map(([row, col]) => [`${row}-${col}`, color]),
  ),
);

const YARD_LOOKUP = new Map(
  Object.entries(YARD_POSITIONS).flatMap(([color, cells]) =>
    cells.map(([row, col]) => [`${row}-${col}`, color]),
  ),
);

const TURN_ROLL_DELAY_MS = 500;
const BOT_MOVE_DELAY_MS = 850;
const TURN_ADVANCE_DELAY_MS = 750;
const DICE_PASS_DELAY_MS = 500;
const TURN_TICK_MS = 250;
const ONLINE_SOCKET_RECONNECT_DELAY_MS = 1500;
const ONLINE_LOBBY_POLL_MS = 2000;
const ONLINE_LOBBY_FAST_POLL_MS = 1000;
const ONLINE_LOBBY_BOT_FILL_POLL_MS = 1000;
const ONLINE_LOBBY_BOT_REVEAL_MS = 1600;
// Must exceed server hung/recovery windows (12s hung claim, 15s full recovery)
// so the client does not leave mid fee-debit and undo an in-flight bot start.
const ONLINE_LOBBY_STUCK_STARTING_MS = 20000;
const MATCH_SNAPSHOT_FALLBACK_POLL_MS = 5000;

function resolveOnlineLobbyPollDelayMs(room, match) {
  if (match) {
    return ONLINE_LOBBY_POLL_MS;
  }

  if (!room) {
    return ONLINE_LOBBY_POLL_MS;
  }

  if (String(room.status || "").toUpperCase() === "FINISHED") {
    return ONLINE_LOBBY_POLL_MS;
  }

  const retryAtMs = room.startRetryAt
    ? new Date(room.startRetryAt).getTime()
    : null;
  if (retryAtMs && retryAtMs > Date.now()) {
    return Math.min(Math.max(retryAtMs - Date.now(), ONLINE_LOBBY_POLL_MS), 10000);
  }

  const isStarting = String(room.status || "").toUpperCase() === "STARTING";
  const waitingDeadlineMs = room.waitingDeadlineAt
    ? new Date(room.waitingDeadlineAt).getTime()
    : null;
  const isTimerElapsed =
    waitingDeadlineMs == null || waitingDeadlineMs <= Date.now();

  if (isStarting || isTimerElapsed) {
    return ONLINE_LOBBY_BOT_FILL_POLL_MS;
  }

  return ONLINE_LOBBY_POLL_MS;
}

function isOnlineLobbyStarting(room) {
  return String(room?.status || "").toUpperCase() === "STARTING";
}
const TOKEN_STEP_ANIMATION_MS = 200;
const CAPTURE_RETURN_STEP_MS = 28;
const CAPTURE_RETURN_SAMPLES_PER_SEGMENT = 4;
const TURN_WARNING_THRESHOLD_SECONDS = 5;
const DICE_ROLL_MIN_SPIN_MS = 500;
const MAIN_PATH_LAST_PROGRESS = 50;
const HOME_LANE_START_PROGRESS = 51;
const HOME_LANE_LAST_PROGRESS = 55;
const FINISHED_PROGRESS = 56;
const SAFE_CELL_KEYS = new Set([
  ...Object.keys(START_CELLS),
  ...Object.keys(STAR_SAFE_CELLS),
]);

const soundController = {
  context: null,
  muted: false,
  diceRollAudio: null,
  matchStartAudio: null,
  tokenCaptureAudio: null,
  homeArrivalAudio: null,
  starLandAudio: null,
  matchWinAudio: null,
  matchLoseAudio: null,
  lobbyMusicAudio: null,
  lobbyMusicActive: false,

  setMuted(nextMuted) {
    this.muted = nextMuted;

    if (nextMuted) {
      this.pauseLobbyMusic();
      return;
    }

    if (this.lobbyMusicActive) {
      this.playLobbyMusic();
    }
  },

  ensureContext() {
    if (typeof window === "undefined") {
      return null;
    }

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextCtor) {
      return null;
    }

    if (!this.context) {
      this.context = new AudioContextCtor();
    }

    if (this.context.state === "suspended") {
      this.context.resume().catch(() => {});
    }

    return this.context;
  },

  pulse({
    frequency,
    startTime,
    duration = 0.08,
    gain = 0.035,
    type = "sine",
    slideTo = null,
  }) {
    if (this.muted) {
      return;
    }

    const context = this.ensureContext();

    if (!context) {
      return;
    }

    const oscillator = context.createOscillator();
    const gainNode = context.createGain();
    const safeStartTime = startTime ?? context.currentTime;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, safeStartTime);

    if (slideTo) {
      oscillator.frequency.exponentialRampToValueAtTime(
        slideTo,
        safeStartTime + duration,
      );
    }

    gainNode.gain.setValueAtTime(0.0001, safeStartTime);
    gainNode.gain.exponentialRampToValueAtTime(
      Math.max(gain, 0.0002),
      safeStartTime + 0.01,
    );
    gainNode.gain.exponentialRampToValueAtTime(
      0.0001,
      safeStartTime + duration,
    );

    oscillator.connect(gainNode);
    gainNode.connect(context.destination);
    oscillator.start(safeStartTime);
    oscillator.stop(safeStartTime + duration + 0.02);
  },

  click() {
    const context = this.ensureContext();

    if (!context) {
      return;
    }

    const start = context.currentTime;
    this.pulse({
      frequency: 760,
      slideTo: 560,
      duration: 0.05,
      gain: 0.085,
      type: "triangle",
      startTime: start,
    });
    this.pulse({
      frequency: 920,
      slideTo: 700,
      duration: 0.03,
      gain: 0.055,
      type: "sine",
      startTime: start + 0.012,
    });
  },

  tick() {
    const context = this.ensureContext();

    if (!context) {
      return;
    }

    this.pulse({
      frequency: 1180,
      slideTo: 960,
      duration: 0.05,
      gain: 0.022,
      type: "square",
      startTime: context.currentTime,
    });
  },

  turnChange() {
    const context = this.ensureContext();

    if (!context) {
      return;
    }

    const start = context.currentTime;
    [420, 560].forEach((frequency, index) => {
      this.pulse({
        frequency,
        duration: 0.08,
        gain: 0.03,
        type: "triangle",
        startTime: start + index * 0.07,
      });
    });
  },

  diceRollSpin() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.diceRollAudio) {
      this.diceRollAudio = new window.Audio(
        "/sounds/frontend_public_sounds_DiceRolling.mp3",
      );
      this.diceRollAudio.preload = "auto";
    }

    this.diceRollAudio.currentTime = 0;
    this.diceRollAudio.play().catch(() => {});
  },

  diceRoll() {
    const context = this.ensureContext();

    if (!context || this.muted) {
      return;
    }

    const start = context.currentTime;
    this.pulse({
      frequency: 300,
      slideTo: 155,
      duration: 0.16,
      gain: 0.036,
      type: "triangle",
      startTime: start,
    });
    this.pulse({
      frequency: 540,
      slideTo: 360,
      duration: 0.11,
      gain: 0.015,
      type: "sine",
      startTime: start + 0.04,
    });
  },

  tokenStep() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.tokenStepAudio) {
      this.tokenStepAudio = new window.Audio("/sounds/passingNext.mp3");
      this.tokenStepAudio.preload = "auto";
    }

    // Clone so multi-cell goti moves can overlap step sounds cleanly.
    const stepAudio = this.tokenStepAudio.cloneNode();
    stepAudio.play().catch(() => {});
  },

  starLand() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.starLandAudio) {
      this.starLandAudio = new window.Audio("/sounds/star-land.mp3");
      this.starLandAudio.preload = "auto";
    }

    this.starLandAudio.currentTime = 0;
    this.starLandAudio.play().catch(() => {});
  },

  homeArrival() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.homeArrivalAudio) {
      this.homeArrivalAudio = new window.Audio(
        "/sounds/freesound_gamestudio-great-success-384935.mp3",
      );
      this.homeArrivalAudio.preload = "auto";
    }

    this.homeArrivalAudio.currentTime = 0;
    this.homeArrivalAudio.play().catch(() => {});
  },

  matchWin() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.matchWinAudio) {
      this.matchWinAudio = new window.Audio(
        "/sounds/u_ss015dykrt-brass-fanfare-with-timpani-and-winchimes-reverberated-146260.mp3",
      );
      this.matchWinAudio.preload = "auto";
    }

    this.matchWinAudio.currentTime = 0;
    this.matchWinAudio.play().catch(() => {});
  },

  matchLose() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.matchLoseAudio) {
      this.matchLoseAudio = new window.Audio(
        "/sounds/alphix-game-over-417465.mp3",
      );
      this.matchLoseAudio.preload = "auto";
    }

    this.matchLoseAudio.currentTime = 0;
    this.matchLoseAudio.play().catch(() => {});
  },

  matchStart() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.matchStartAudio) {
      this.matchStartAudio = new window.Audio("/sounds/ludoking_start.mp3");
      this.matchStartAudio.preload = "auto";
    }

    this.matchStartAudio.currentTime = 0;
    this.matchStartAudio.play().catch(() => {});
  },

  tokenCapture() {
    if (this.muted || typeof window === "undefined") {
      return;
    }

    if (!this.tokenCaptureAudio) {
      this.tokenCaptureAudio = new window.Audio("/sounds/fahhh_KcgAXfs.mp3");
      this.tokenCaptureAudio.preload = "auto";
    }

    this.tokenCaptureAudio.currentTime = 0;
    this.tokenCaptureAudio.play().catch(() => {});
  },

  playLobbyMusic() {
    if (this.muted || typeof window === "undefined" || !this.lobbyMusicActive) {
      return;
    }

    if (!this.lobbyMusicAudio) {
      this.lobbyMusicAudio = new window.Audio("/sounds/ludo_king.mp3");
      this.lobbyMusicAudio.preload = "auto";
      this.lobbyMusicAudio.loop = true;
      this.lobbyMusicAudio.volume = 0.45;
    }

    this.lobbyMusicAudio.play().catch(() => {});
  },

  pauseLobbyMusic() {
    if (this.lobbyMusicAudio) {
      this.lobbyMusicAudio.pause();
    }
  },

  setLobbyMusicActive(active) {
    this.lobbyMusicActive = active;

    if (active) {
      this.playLobbyMusic();
      return;
    }

    this.pauseLobbyMusic();

    if (this.lobbyMusicAudio) {
      this.lobbyMusicAudio.currentTime = 0;
    }
  },

  resumeLobbyMusicIfNeeded() {
    if (this.lobbyMusicActive) {
      this.playLobbyMusic();
    }
  },
};

function resolveTokenCell(color, progress, tokenIndex) {
  if (progress === -1) {
    return YARD_POSITIONS[color][tokenIndex];
  }

  if (progress >= 0 && progress <= MAIN_PATH_LAST_PROGRESS) {
    return BOARD_PATH[(START_OFFSETS[color] + progress) % 52];
  }

  if (
    progress >= HOME_LANE_START_PROGRESS &&
    progress <= HOME_LANE_LAST_PROGRESS
  ) {
    return HOME_LANES[color][progress - HOME_LANE_START_PROGRESS];
  }

  return [7, 7];
}

/**
 * Finished-token anchors — kept well inside each triangle (not on edges).
 * Diamond spans ~40–60% of board; zone centers sit inward from the tip.
 */
const HOME_FINISH_ZONE = {
  red: { left: 44.5, top: 50 },
  green: { left: 50, top: 44.5 },
  yellow: { left: 55.5, top: 50 },
  blue: { left: 50, top: 55.5 },
};

/** Compact offsets so pins + rings stay inside the triangle. */
const HOME_FINISH_LAYOUTS = {
  red: {
    1: [{ x: 0, y: 0 }],
    2: [
      { x: 0.3, y: -2.4 },
      { x: 0.3, y: 2.4 },
    ],
    3: [
      { x: -0.6, y: -2.5 },
      { x: -0.6, y: 2.5 },
      { x: 1.6, y: 0 },
    ],
    4: [
      { x: -0.8, y: -2.3 },
      { x: -0.8, y: 2.3 },
      { x: 1.7, y: -1.2 },
      { x: 1.7, y: 1.2 },
    ],
  },
  green: {
    1: [{ x: 0, y: 0 }],
    2: [
      { x: -2.4, y: 0.3 },
      { x: 2.4, y: 0.3 },
    ],
    3: [
      { x: -2.5, y: -0.6 },
      { x: 2.5, y: -0.6 },
      { x: 0, y: 1.6 },
    ],
    4: [
      { x: -2.3, y: -0.8 },
      { x: 2.3, y: -0.8 },
      { x: -1.2, y: 1.7 },
      { x: 1.2, y: 1.7 },
    ],
  },
  yellow: {
    1: [{ x: 0, y: 0 }],
    2: [
      { x: -0.3, y: -2.4 },
      { x: -0.3, y: 2.4 },
    ],
    3: [
      { x: 0.6, y: -2.5 },
      { x: 0.6, y: 2.5 },
      { x: -1.6, y: 0 },
    ],
    4: [
      { x: 0.8, y: -2.3 },
      { x: 0.8, y: 2.3 },
      { x: -1.7, y: -1.2 },
      { x: -1.7, y: 1.2 },
    ],
  },
  blue: {
    1: [{ x: 0, y: 0 }],
    2: [
      { x: -2.4, y: -0.3 },
      { x: 2.4, y: -0.3 },
    ],
    3: [
      { x: -2.5, y: 0.6 },
      { x: 2.5, y: 0.6 },
      { x: 0, y: -1.6 },
    ],
    4: [
      { x: -2.3, y: 0.8 },
      { x: 2.3, y: 0.8 },
      { x: -1.2, y: -1.7 },
      { x: 1.2, y: -1.7 },
    ],
  },
};

function getHomeFinishCenterPercent(color, finishSlot, finishCount) {
  const zone = HOME_FINISH_ZONE[color] ?? HOME_FINISH_ZONE.red;
  const count = Math.min(Math.max(finishCount || 1, 1), 4);
  const slot = Math.min(Math.max(finishSlot || 0, 0), count - 1);
  const layouts = HOME_FINISH_LAYOUTS[color] ?? HOME_FINISH_LAYOUTS.red;
  const fan = layouts[count][slot] ?? { x: 0, y: 0 };

  return {
    left: zone.left + fan.x,
    top: zone.top + fan.y,
  };
}

function getCellCenterPercent(row, col) {
  return {
    left: ((col + 0.5) / 15) * 100,
    top: ((row + 0.5) / 15) * 100,
  };
}

function getYardSlotCenterPercent(color, tokenIndex) {
  const houseOriginByColor = {
    red: { left: 0, top: 0 },
    green: { left: 60, top: 0 },
    yellow: { left: 60, top: 60 },
    blue: { left: 0, top: 60 },
  };
  const slotCenterByIndex = [
    { left: 35, top: 35 },
    { left: 65, top: 35 },
    { left: 35, top: 65 },
    { left: 65, top: 65 },
  ];

  const houseOrigin = houseOriginByColor[color] ?? houseOriginByColor.red;
  const slotCenter = slotCenterByIndex[tokenIndex] ?? slotCenterByIndex[0];

  return {
    left: houseOrigin.left + slotCenter.left * 0.4,
    top: houseOrigin.top + slotCenter.top * 0.4,
  };
}

function samplePathPositions(anchorPositions) {
  if (anchorPositions.length <= 1) {
    return anchorPositions;
  }

  const sampledPositions = [anchorPositions[0]];

  for (let anchorIndex = 0; anchorIndex < anchorPositions.length - 1; anchorIndex += 1) {
    const currentAnchor = anchorPositions[anchorIndex];
    const nextAnchor = anchorPositions[anchorIndex + 1];

    for (
      let sampleIndex = 1;
      sampleIndex <= CAPTURE_RETURN_SAMPLES_PER_SEGMENT;
      sampleIndex += 1
    ) {
      const progress = sampleIndex / CAPTURE_RETURN_SAMPLES_PER_SEGMENT;
      sampledPositions.push({
        left:
          currentAnchor.left + (nextAnchor.left - currentAnchor.left) * progress,
        top:
          currentAnchor.top + (nextAnchor.top - currentAnchor.top) * progress,
      });
    }
  }

  return sampledPositions;
}

// Dice bias for the offline board. The online server mirrors these in
// server/src/main/kotlin/com/craft/ludo/gameplay/bot/BotDiceBias.kt, and
// BotDiceBiasTests fails when the two sides drift apart. Change both together.
const BOT_KILL_FAVOR_2P = 55;
const USER_KILL_FAVOR_2P = 30;
const BOT_KILL_FAVOR_MULTI = 55;
const USER_KILL_FAVOR_MULTI = 30;
const BOT_SIX_BOOST_PERCENT = 80;
const USER_SIX_BOOST_PERCENT = 80;
const TARGET_PLAYER_TO_BOT_SIX_RATIO = 7 / 11;
/** Bot→bot kill favor (~2–3 of 10), kept low so bots do not farm each other. */
const BOT_VS_BOT_KILL_FAVOR_PERCENT = 25;
/** Home-finish dice forcing is disabled (0) so bots roll home finishes naturally. */
const BOT_HOME_FINISH_FAVOR_PERCENT = 0;

function killFavorPercentForBot(players) {
  return players.length === 2 ? BOT_KILL_FAVOR_2P : BOT_KILL_FAVOR_MULTI;
}

function killFavorPercentForUser(players) {
  return players.length === 2 ? USER_KILL_FAVOR_2P : USER_KILL_FAVOR_MULTI;
}
const FIRST_SIX_MIN_ROLL_NUMBER = 2;
const FIRST_SIX_MAX_ROLL_NUMBER = 3;
const MIN_TOTAL_SIXES_BEFORE_BALANCE = 3;
const MAX_SIX_PROBABILITY = 0.90;
const FIRST_SIX_WINDOW_MIN_PROBABILITY = 0.80;
const FIRST_SIX_WINDOW_MAX_PROBABILITY = 0.90;
const YARD_SIX_NUDGE_MIN = 0.18;
const YARD_SIX_NUDGE_RANGE = 0.12;

function aggregateBotMatchSixRolls(players) {
  return players
    .filter((player) => player.isBot && !player.isAbandoned)
    .reduce((total, player) => total + (player.matchSixCount ?? 0), 0);
}

function aggregatePlayerMatchSixRolls(players) {
  return players
    .filter((player) => !player.isBot && !player.isAbandoned)
    .reduce((total, player) => total + (player.matchSixCount ?? 0), 0);
}

function playerNeedsSixToOpen(tokens) {
  const hasYardToken = tokens.some((progress) => progress === -1);
  const hasTokenOnBoard = tokens.some(
    (progress) => progress >= 0 && progress <= MAIN_PATH_LAST_PROGRESS,
  );
  return hasYardToken && !hasTokenOnBoard;
}

function buildDiceRollContext(players, playerIndex) {
  const roller = players[playerIndex];
  if (!roller) {
    return {
      rollerMatchDiceRollCount: 0,
      rollerMatchSixCount: 0,
      botMatchSixRolls: 0,
      playerMatchSixRolls: 0,
      needsSixToOpen: false,
    };
  }

  return {
    rollerMatchDiceRollCount: roller.matchDiceRollCount ?? 0,
    rollerMatchSixCount: roller.matchSixCount ?? 0,
    botMatchSixRolls: aggregateBotMatchSixRolls(players),
    playerMatchSixRolls: aggregatePlayerMatchSixRolls(players),
    needsSixToOpen: playerNeedsSixToOpen(roller.tokens),
  };
}

function incrementPlayerRollStats(players, playerIndex, dice) {
  return players.map((player, index) => {
    if (index !== playerIndex) {
      return player;
    }
    return {
      ...player,
      matchDiceRollCount: (player.matchDiceRollCount ?? 0) + 1,
      matchSixCount: (player.matchSixCount ?? 0) + (dice === 6 ? 1 : 0),
    };
  });
}

function allowsFirstSixOnThisRoll(rollerMatchSixCount, nextRollNumber, needsSixToOpen = false) {
  if (rollerMatchSixCount > 0) {
    return true;
  }
  if (nextRollNumber < FIRST_SIX_MIN_ROLL_NUMBER && !needsSixToOpen) {
    return false;
  }
  return true;
}

function computeSixProbabilityNudge(isBot, botMatchSixRolls, playerMatchSixRolls) {
  const totalSixes = botMatchSixRolls + playerMatchSixRolls;
  if (totalSixes < MIN_TOTAL_SIXES_BEFORE_BALANCE) {
    return 0;
  }

  const expectedPlayerSixes = botMatchSixRolls * TARGET_PLAYER_TO_BOT_SIX_RATIO;
  const playerGap = expectedPlayerSixes - playerMatchSixRolls;
  const expectedBotSixes = TARGET_PLAYER_TO_BOT_SIX_RATIO <= 0
    ? botMatchSixRolls
    : playerMatchSixRolls / TARGET_PLAYER_TO_BOT_SIX_RATIO;
  const botGap = expectedBotSixes - botMatchSixRolls;
  const jitter = (Math.random() - 0.5) * 0.02;

  if (isBot) {
    if (botGap > 0.75) {
      return Math.min(0.10, Math.max(0, botGap * 0.03)) + jitter;
    }
    if (botGap < -1.0) {
      return Math.max(-0.05, Math.min(0, botGap * 0.015)) + jitter;
    }
    return jitter * 0.4;
  }

  if (playerGap > 0.75) {
    return Math.min(0.08, Math.max(0, playerGap * 0.022)) + jitter;
  }
  if (playerGap < -1.0) {
    return Math.max(-0.05, Math.min(0, playerGap * 0.015)) + jitter;
  }
  return jitter * 0.4;
}

function isInFirstSixHuntWindow(context, nextRollNumber) {
  return (
    context.rollerMatchSixCount === 0 &&
    nextRollNumber >= FIRST_SIX_MIN_ROLL_NUMBER &&
    nextRollNumber <= FIRST_SIX_MAX_ROLL_NUMBER
  );
}

function firstSixHuntWindowProbability() {
  return (
    FIRST_SIX_WINDOW_MIN_PROBABILITY +
    Math.random() * (FIRST_SIX_WINDOW_MAX_PROBABILITY - FIRST_SIX_WINDOW_MIN_PROBABILITY)
  );
}

function yardOpeningSixNudge(context) {
  if (!context.needsSixToOpen) {
    return 0;
  }
  return YARD_SIX_NUDGE_MIN + Math.random() * YARD_SIX_NUDGE_RANGE;
}

function resolveAllowSix(consecutiveSixCount, isBot, context) {
  const nextRollNumber = context.rollerMatchDiceRollCount + 1;
  if (
    !allowsFirstSixOnThisRoll(
      context.rollerMatchSixCount,
      nextRollNumber,
      context.needsSixToOpen,
    )
  ) {
    return false;
  }
  return (consecutiveSixCount ?? 0) < 2;
}

function rollWeightedSixOrLow(allowSix, baseSixProbability, context, isBot) {
  if (!allowSix) {
    return Math.floor(Math.random() * 5) + 1;
  }

  const nextRollNumber = context.rollerMatchDiceRollCount + 1;
  const sixProbability = isInFirstSixHuntWindow(context, nextRollNumber)
    ? Math.min(MAX_SIX_PROBABILITY, Math.max(0, firstSixHuntWindowProbability()))
    : Math.min(
        MAX_SIX_PROBABILITY,
        Math.max(
          0,
          baseSixProbability +
            computeSixProbabilityNudge(
              isBot,
              context.botMatchSixRolls,
              context.playerMatchSixRolls,
            ) +
            yardOpeningSixNudge(context),
        ),
      );

  if (Math.random() < sixProbability) {
    return 6;
  }
  return Math.floor(Math.random() * 5) + 1;
}

function rollDiceValue(consecutiveSixCount = 0) {
  if (consecutiveSixCount >= 2) {
    return Math.floor(Math.random() * 5) + 1;
  }

  return Math.floor(Math.random() * 6) + 1;
}

function findKillDiceValues(players, playerIndex) {
  return findCaptureDiceValues(players, playerIndex, { humansOnly: true });
}

function findBotOnlyKillDiceValues(players, playerIndex) {
  const roller = players[playerIndex];
  if (!roller?.isBot) {
    return [];
  }
  const humanKills = new Set(findCaptureDiceValues(players, playerIndex, { humansOnly: true }));
  const botKills = findCaptureDiceValues(players, playerIndex, { botsOnly: true });
  return botKills.filter((face) => !humanKills.has(face));
}

function findCaptureDiceValues(players, playerIndex, { humansOnly = false, botsOnly = false } = {}) {
  const roller = players[playerIndex];
  if (!roller) {
    return [];
  }

  const killFaces = new Set();

  for (let dice = 1; dice <= 6; dice += 1) {
    roller.tokens.forEach((progress, tokenIndex) => {
      if (!canMoveToken(progress, dice)) {
        return;
      }
      const nextProgress = progress === -1 ? 0 : progress + dice;
      if (nextProgress < 0 || nextProgress > MAIN_PATH_LAST_PROGRESS) {
        return;
      }
      const landingKey = getBoardCellKey(roller.color, nextProgress, tokenIndex);
      if (SAFE_CELL_KEYS.has(landingKey)) {
        return;
      }
      const wouldCapture = players.some((opponent, opponentIndex) => {
        if (opponentIndex === playerIndex || opponent.isAbandoned) {
          return false;
        }
        if (humansOnly && opponent.isBot) {
          return false;
        }
        if (botsOnly && !opponent.isBot) {
          return false;
        }
        return opponent.tokens.some((opponentProgress, opponentTokenIndex) => {
          if (opponentProgress < 0 || opponentProgress > MAIN_PATH_LAST_PROGRESS) {
            return false;
          }
          return (
            getBoardCellKey(opponent.color, opponentProgress, opponentTokenIndex) ===
            landingKey
          );
        });
      });
      if (wouldCapture) {
        killFaces.add(dice);
      }
    });
  }

  return [...killFaces];
}

/** Share of engaged hunts that still capture on the spot, so kills stay unpredictable. */
const STALK_INSTANT_KILL_PERCENT = 22;
/** Farthest gap (in board steps) the bot will start closing on a human token. */
const STALK_MAX_CHASE_STEPS = 12;
const STALK_MIN_PLANNED_ROUNDS = 2;
const STALK_MAX_PLANNED_ROUNDS = 3;
/** Sixes grant an extra turn and can open yard tokens, so approach steps stay below six. */
const STALK_MAX_APPROACH_FACE = 5;

function botDiceDecision(dice, stalkPlan = null, forcedTokenIndex = null) {
  return { dice, stalkPlan, forcedTokenIndex };
}

function isStalkableHunter(player) {
  return Boolean(player?.isBot) && !player?.isAbandoned;
}

function isStalkableTarget(player) {
  return Boolean(player) && !player.isBot && !player.isAbandoned;
}

/** Board cell of a token worth hunting, or null when it cannot be captured there. */
function stalkTargetCellKey(target, targetTokenIndex) {
  const progress = target.tokens[targetTokenIndex];
  if (progress == null || progress < 0 || progress > MAIN_PATH_LAST_PROGRESS) {
    return null;
  }
  const cellKey = getBoardCellKey(target.color, progress, targetTokenIndex);
  return SAFE_CELL_KEYS.has(cellKey) ? null : cellKey;
}

/**
 * Board steps needed for one hunter token to land exactly on the target cell,
 * or null when the cell is behind the token or out of reach.
 */
function stepsToReachCell(
  hunter,
  hunterTokenIndex,
  targetCellKey,
  maxSteps = STALK_MAX_CHASE_STEPS,
) {
  const progress = hunter.tokens[hunterTokenIndex];
  if (progress == null || progress < 0 || progress > MAIN_PATH_LAST_PROGRESS) {
    return null;
  }

  for (let steps = 1; steps <= maxSteps; steps += 1) {
    const nextProgress = progress + steps;
    if (nextProgress > MAIN_PATH_LAST_PROGRESS) {
      return null;
    }
    if (
      getBoardCellKey(hunter.color, nextProgress, hunterTokenIndex) === targetCellKey
    ) {
      return steps;
    }
  }

  return null;
}

/** Every hunter/prey pairing within chasing range, including gaps larger than one roll. */
function findStalkCandidates(players, playerIndex, maxSteps = STALK_MAX_CHASE_STEPS) {
  const hunter = players[playerIndex];
  if (!isStalkableHunter(hunter)) {
    return [];
  }

  const candidates = [];

  players.forEach((target, targetPlayerIndex) => {
    if (targetPlayerIndex === playerIndex || !isStalkableTarget(target)) {
      return;
    }

    target.tokens.forEach((_, targetTokenIndex) => {
      const targetCellKey = stalkTargetCellKey(target, targetTokenIndex);
      if (!targetCellKey) {
        return;
      }

      hunter.tokens.forEach((__, hunterTokenIndex) => {
        const steps = stepsToReachCell(
          hunter,
          hunterTokenIndex,
          targetCellKey,
          maxSteps,
        );
        if (steps == null) {
          return;
        }

        candidates.push({
          hunterTokenIndex,
          targetPlayerIndex,
          targetTokenIndex,
          steps,
        });
      });
    });
  });

  return candidates;
}

/** True when an approach landing could be captured before the hunt finishes. */
function isStalkLandingRisky(players, playerIndex, cellKey) {
  if (SAFE_CELL_KEYS.has(cellKey)) {
    return false;
  }
  return isCellThreatenedByOpponents(players, playerIndex, cellKey);
}

/**
 * Face that closes part of the gap without landing on the prey yet, splitting
 * the gap across the rounds left so the hunt finishes roughly on schedule.
 * Returns null when the prey is already one step away and cannot be shadowed.
 */
function choosePartialStalkFace(
  players,
  playerIndex,
  hunterTokenIndex,
  steps,
  roundsLeft,
) {
  const hunter = players[playerIndex];
  const progress = hunter?.tokens?.[hunterTokenIndex];
  if (progress == null || progress < 0 || progress > MAIN_PATH_LAST_PROGRESS) {
    return null;
  }

  const maxFace = Math.min(STALK_MAX_APPROACH_FACE, steps - 1);
  if (maxFace < 1) {
    return null;
  }

  // Leave at least one step for every round still to come.
  const rounds = Math.max(1, roundsLeft);
  const reserved = rounds - 1;
  const idealFace = Math.min(maxFace, Math.max(1, Math.ceil(steps / rounds)));
  const window = [];

  for (
    let face = Math.max(1, idealFace - 1);
    face <= Math.min(maxFace, idealFace + 1);
    face += 1
  ) {
    if (face <= steps - reserved || face === 1) {
      window.push(face);
    }
  }

  if (!window.length) {
    window.push(idealFace);
  }

  const quietLandings = window.filter(
    (face) =>
      !isStalkLandingRisky(
        players,
        playerIndex,
        getBoardCellKey(hunter.color, progress + face, hunterTokenIndex),
      ),
  );
  const pool = quietLandings.length ? quietLandings : window;

  return pool[Math.floor(Math.random() * pool.length)];
}

function canFinishStalkThisTurn(steps, allowSix) {
  return steps >= 1 && steps <= 6 && (allowSix || steps !== 6);
}

/** Advance a hunt the bot already committed to, or null when the prey got away. */
function continueStalk(players, playerIndex, plan, allowSix) {
  if (plan.hunterPlayerIndex !== playerIndex) {
    return null;
  }

  const hunter = players[playerIndex];
  if (!isStalkableHunter(hunter)) {
    return null;
  }

  const target = players[plan.targetPlayerIndex];
  if (!isStalkableTarget(target)) {
    return null;
  }

  const targetCellKey = stalkTargetCellKey(target, plan.targetTokenIndex);
  if (!targetCellKey) {
    return null;
  }

  const steps = stepsToReachCell(hunter, plan.hunterTokenIndex, targetCellKey);
  if (steps == null) {
    return null;
  }

  const roundsLeft = Math.max(1, plan.plannedRounds - plan.roundsSpent);
  const canFinish = canFinishStalkThisTurn(steps, allowSix);

  if (canFinish && roundsLeft <= 1) {
    return botDiceDecision(steps, null, plan.hunterTokenIndex);
  }

  const partialFace = choosePartialStalkFace(
    players,
    playerIndex,
    plan.hunterTokenIndex,
    steps,
    roundsLeft,
  );

  if (partialFace == null) {
    return canFinish ? botDiceDecision(steps, null, plan.hunterTokenIndex) : null;
  }

  return botDiceDecision(
    partialFace,
    { ...plan, roundsSpent: plan.roundsSpent + 1 },
    plan.hunterTokenIndex,
  );
}

/** Open a new hunt on the nearest human token, staging it over 2-3 rounds. */
function startStalk(players, playerIndex, allowSix) {
  const candidates = findStalkCandidates(players, playerIndex);
  if (!candidates.length) {
    return null;
  }

  const nearestSteps = Math.min(...candidates.map((candidate) => candidate.steps));
  const nearest = candidates.filter(
    (candidate) => candidate.steps === nearestSteps,
  );
  const chosen = nearest[Math.floor(Math.random() * nearest.length)];
  const canFinish = canFinishStalkThisTurn(chosen.steps, allowSix);

  if (canFinish && Math.random() * 100 < STALK_INSTANT_KILL_PERCENT) {
    return botDiceDecision(chosen.steps, null, chosen.hunterTokenIndex);
  }

  const plannedRounds =
    STALK_MIN_PLANNED_ROUNDS +
    Math.floor(
      Math.random() * (STALK_MAX_PLANNED_ROUNDS - STALK_MIN_PLANNED_ROUNDS + 1),
    );
  const partialFace = choosePartialStalkFace(
    players,
    playerIndex,
    chosen.hunterTokenIndex,
    chosen.steps,
    plannedRounds,
  );

  if (partialFace == null) {
    return canFinish
      ? botDiceDecision(chosen.steps, null, chosen.hunterTokenIndex)
      : null;
  }

  return botDiceDecision(
    partialFace,
    {
      hunterPlayerIndex: playerIndex,
      hunterTokenIndex: chosen.hunterTokenIndex,
      targetPlayerIndex: chosen.targetPlayerIndex,
      targetTokenIndex: chosen.targetTokenIndex,
      plannedRounds,
      roundsSpent: 1,
    },
    chosen.hunterTokenIndex,
  );
}

/**
 * Dice face for a bot that hunts human tokens across turns rather than snapping
 * to the capture face. An in-flight hunt always continues; the kill favor percent
 * only gates whether a new hunt starts. Null means roll normally.
 */
function resolveStalkDice(
  players,
  playerIndex,
  allowSix,
  killFavorPercent,
  existingPlan,
) {
  if (!isStalkableHunter(players[playerIndex])) {
    return null;
  }

  if (existingPlan) {
    const continued = continueStalk(players, playerIndex, existingPlan, allowSix);
    if (continued) {
      return continued;
    }
  }

  if (Math.random() * 100 >= killFavorPercent) {
    return null;
  }

  return startStalk(players, playerIndex, allowSix);
}

/** Hunt this bot is currently committed to, if any. */
function stalkPlanFor(plans, playerIndex) {
  return (
    (plans ?? []).find((plan) => plan.hunterPlayerIndex === playerIndex) ?? null
  );
}

/** Replace only this bot's hunt, leaving other bots' hunts untouched. */
function upsertStalkPlan(plans, playerIndex, plan) {
  const others = (plans ?? []).filter(
    (existing) => existing.hunterPlayerIndex !== playerIndex,
  );
  return plan ? [...others, plan] : others;
}

/** Tokens of `playerIndex` that land exactly on the home square with a single face. */
function findHomeFinishOptions(players, playerIndex) {
  const roller = players[playerIndex];
  if (!roller) {
    return [];
  }

  return roller.tokens.reduce((options, progress, tokenIndex) => {
    if (progress < 0 || progress >= FINISHED_PROGRESS) {
      return options;
    }
    const dice = FINISHED_PROGRESS - progress;
    if (dice >= 1 && dice <= 6 && canMoveToken(progress, dice)) {
      options.push({ tokenIndex, dice });
    }
    return options;
  }, []);
}

function rollWithBotVsBotKillFavor(players, playerIndex, allowSix) {
  const roller = players[playerIndex];
  if (!roller?.isBot) {
    return null;
  }
  const botOnlyKills = findBotOnlyKillDiceValues(players, playerIndex).filter(
    (face) => allowSix || face !== 6,
  );
  if (!botOnlyKills.length) {
    return null;
  }
  if (Math.random() * 100 >= BOT_VS_BOT_KILL_FAVOR_PERCENT) {
    return null;
  }
  return botOnlyKills[Math.floor(Math.random() * botOnlyKills.length)];
}

/**
 * Bot rolls with kill favor and staged hunts on human tokens. Home finish is
 * rolled naturally without forcing the exact finishing face. Uses the same
 * triple-six rule as human players.
 */
function rollBotDiceValue(
  consecutiveSixCount,
  players,
  playerIndex,
  context,
  stalkPlan,
) {
  const diceContext = context ?? buildDiceRollContext(players, playerIndex);
  const allowSix = resolveAllowSix(consecutiveSixCount, true, diceContext);

  const stalked = resolveStalkDice(
    players,
    playerIndex,
    allowSix,
    killFavorPercentForBot(players),
    stalkPlan,
  );
  if (stalked) {
    return stalked;
  }

  const botVsBot = rollWithBotVsBotKillFavor(players, playerIndex, allowSix);
  if (botVsBot != null) {
    return botDiceDecision(botVsBot);
  }

  const baseSixProbability =
    (consecutiveSixCount ?? 0) >= 2
      ? 0
      : (1 / 6) * (1 + BOT_SIX_BOOST_PERCENT / 100);
  return botDiceDecision(
    rollWeightedSixOrLow(allowSix, baseSixProbability, diceContext, true),
  );
}

function rollUserDiceValue(consecutiveSixCount, players, playerIndex, context) {
  const diceContext = context ?? buildDiceRollContext(players, playerIndex);
  const allowSix = resolveAllowSix(consecutiveSixCount, false, diceContext);
  const killDice = findKillDiceValues(players, playerIndex).filter(
    (face) => allowSix || face !== 6,
  );

  if (killDice.length > 0 && Math.random() * 100 < killFavorPercentForUser(players)) {
    return killDice[Math.floor(Math.random() * killDice.length)];
  }

  const baseSixProbability =
    (consecutiveSixCount ?? 0) >= 2
      ? 0
      : (1 / 6) * (1 + USER_SIX_BOOST_PERCENT / 100);
  return rollWeightedSixOrLow(
    allowSix,
    baseSixProbability,
    diceContext,
    false,
  );
}

function canMoveToken(progress, diceValue) {
  if (progress === -1) {
    return diceValue === 6;
  }

  if (progress >= FINISHED_PROGRESS) {
    return false;
  }

  return progress + diceValue <= FINISHED_PROGRESS;
}

function getMovableTokenIndexes(player, diceValue) {
  return player.tokens.reduce((movable, progress, tokenIndex) => {
    if (canMoveToken(progress, diceValue)) {
      movable.push(tokenIndex);
    }

    return movable;
  }, []);
}

function isTokenSelectable(selectableTokenIndexes, tokenIndex) {
  if (!selectableTokenIndexes?.length) {
    return false;
  }

  const normalizedIndex = Number(tokenIndex);
  return selectableTokenIndexes.some(
    (index) => Number(index) === normalizedIndex,
  );
}

function resolveForcedAutoMoveToken(selectableTokenIndexes) {
  // Only auto-play when there is exactly one legal move.
  // If a six can also open yard tokens, let the player choose.
  if (!selectableTokenIndexes || selectableTokenIndexes.length !== 1) {
    return null;
  }

  return Number(selectableTokenIndexes[0]);
}

const MAX_MISSED_TURNS = 3;

function applyLocalMissedTurn(match, playerIndex) {
  const activePlayer = match.players[playerIndex];
  const nextMissedTurns = (activePlayer.missedTurns ?? 0) + 1;
  const playersWithMiss = match.players.map((player, index) =>
    index === playerIndex
      ? { ...player, missedTurns: nextMissedTurns }
      : player,
  );

  if (nextMissedTurns < MAX_MISSED_TURNS) {
    const warningDetail =
      nextMissedTurns >= MAX_MISSED_TURNS - 1
        ? "ran out of time. One more miss and you will be removed from the match."
        : "ran out of time.";

    return startPlayerTurn(
      {
        ...match,
        players: playersWithMiss,
        dice: null,
        selectableTokenIndexes: [],
        events: prependMatchEvent(
          match.events,
          activePlayer.name,
          warningDetail,
        ),
      },
      (playerIndex + 1) % match.players.length,
    );
  }

  const abandonedPlayers = playersWithMiss.map((player, index) =>
    index === playerIndex
      ? {
          ...player,
          id: `abandoned_${player.id}`,
          isAbandoned: true,
          tokens: [],
        }
      : player,
  );
  const remainingPlayers = abandonedPlayers.filter(
    (player) => !player.isAbandoned,
  );
  const remainingHumans = remainingPlayers.filter((player) => !player.isBot);
  const forfeitWinner =
    match.players.length === 2 && remainingPlayers.length === 1
      ? remainingPlayers[0]
      : null;
  const botWinner =
    !forfeitWinner && remainingHumans.length === 0 && remainingPlayers.length > 0
      ? remainingPlayers[0]
      : null;
  const winner = forfeitWinner || botWinner;

  let events = prependMatchEvent(
    match.events,
    "System",
    `${activePlayer.name} was removed after missing ${MAX_MISSED_TURNS} turns.`,
  );

  if (forfeitWinner) {
    events = prependMatchEvent(
      events,
      "System",
      `${forfeitWinner.name} won because ${activePlayer.name} was auto-removed after missing ${MAX_MISSED_TURNS} turns.`,
    );
  }

  if (winner) {
    return {
      ...match,
      players: abandonedPlayers,
      dice: null,
      selectableTokenIndexes: [],
      pendingNextPlayerIndex: null,
      phase: "finished",
      winnerId: winner.id,
      winnerDisplayName: winner.name,
      winnerReason: forfeitWinner
        ? "FORFEIT_MISSED_TURNS"
        : botWinner
          ? "ABANDON_BOT"
          : match.winnerReason,
      events,
    };
  }

  return startPlayerTurn(
    {
      ...match,
      players: abandonedPlayers,
      dice: null,
      selectableTokenIndexes: [],
      events,
    },
    (playerIndex + 1) % match.players.length,
  );
}

function buildOptimisticTokenMove(match, tokenIndex, userId) {
  if (
    !match ||
    match.phase !== "awaiting-move" ||
    match.currentTurnUserId !== userId ||
    !isTokenSelectable(match.selectableTokenIndexes, tokenIndex)
  ) {
    return null;
  }

  const playerIndex = match.players.findIndex((player) => player.id === userId);

  if (playerIndex < 0) {
    return null;
  }

  const diceValue = Number(match.dice);
  const currentProgress = match.players[playerIndex].tokens[tokenIndex];

  if (!Number.isFinite(diceValue) || diceValue < 1 || !canMoveToken(currentProgress, diceValue)) {
    return null;
  }

  const nextProgress = currentProgress === -1 ? 0 : currentProgress + diceValue;
  const players = match.players.map((player, index) => {
    if (index !== playerIndex) {
      return {
        ...player,
        tokens: [...player.tokens],
      };
    }

    const tokens = [...player.tokens];
    tokens[tokenIndex] = nextProgress;
    return {
      ...player,
      tokens,
    };
  });

  return {
    ...match,
    players,
    selectableTokenIndexes: [],
    // Bump client-side sequence so stale equal/older snapshots cannot
    // temporarily overwrite this optimistic move and cause visual reverts.
    sequence:
      typeof match.sequence === "number" ? match.sequence + 1 : match.sequence,
  };
}

function getBoardCellKey(color, progress, tokenIndex = 0) {
  const [row, col] = resolveTokenCell(color, progress, tokenIndex);
  return `${row}-${col}`;
}

function prependMatchEvent(events, actor, detail) {
  return [
    {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      actor,
      detail,
    },
    ...events,
  ].slice(0, 5);
}

function normalizeMatchPlayers(players, userPlayerId) {
  const usedNames = [];

  return players.map((player, index) => {
    const isUser = player.id === userPlayerId && index === 0;
    const isBot = !isUser;
    let name = player.name;

    if (isBot) {
      name = pickStableBotName(player.id || `${player.color}-${index}`, usedNames);
      usedNames.push(name);
    }

    return {
      ...player,
      isBot,
      name,
    };
  });
}

const PLAYER_CARD_COLOR_ORDER = ["red", "green", "yellow", "blue"];
const PLAYER_CARD_BOTTOM_RIGHT_COLOR = "yellow";
const TURN_COLOR_ORDER = ["red", "green", "yellow", "blue"];

function sortPlayersByTurnOrder(players) {
  return [...players].sort((left, right) => {
    const leftIndex = TURN_COLOR_ORDER.indexOf(left.color);
    const rightIndex = TURN_COLOR_ORDER.indexOf(right.color);

    return (
      (leftIndex === -1 ? TURN_COLOR_ORDER.length : leftIndex) -
      (rightIndex === -1 ? TURN_COLOR_ORDER.length : rightIndex)
    );
  });
}

function resolvePlayerCardRows(players, userPlayerId) {
  const playerByColor = new Map(
    players.map((player) => [player.color, player]),
  );
  const userPlayer = players.find((player) => player.id === userPlayerId);

  if (!userPlayer) {
    return {
      topPlayers: [
        playerByColor.get(PLAYER_CARD_COLOR_ORDER[0]) ?? null,
        playerByColor.get(PLAYER_CARD_COLOR_ORDER[1]) ?? null,
      ],
      bottomPlayers: [
        playerByColor.get(PLAYER_CARD_COLOR_ORDER[3]) ?? null,
        playerByColor.get(PLAYER_CARD_COLOR_ORDER[2]) ?? null,
      ],
    };
  }

  const userColorIndex = PLAYER_CARD_COLOR_ORDER.indexOf(userPlayer.color);
  const rotatedColors = PLAYER_CARD_COLOR_ORDER.map(
    (_, slotIndex) =>
      PLAYER_CARD_COLOR_ORDER[
        (userColorIndex +
          slotIndex -
          PLAYER_CARD_COLOR_ORDER.indexOf(PLAYER_CARD_BOTTOM_RIGHT_COLOR) +
          PLAYER_CARD_COLOR_ORDER.length) %
          PLAYER_CARD_COLOR_ORDER.length
      ],
  );

  return {
    topPlayers: [
      playerByColor.get(rotatedColors[0]) ?? null,
      playerByColor.get(rotatedColors[1]) ?? null,
    ],
    bottomPlayers: [
      playerByColor.get(rotatedColors[3]) ?? null,
      playerByColor.get(rotatedColors[2]) ?? null,
    ],
  };
}

function getBoardRotationQuarterTurns(userColor) {
  const userColorIndex = PLAYER_CARD_COLOR_ORDER.indexOf(userColor);
  const targetIndex = PLAYER_CARD_COLOR_ORDER.indexOf(
    PLAYER_CARD_BOTTOM_RIGHT_COLOR,
  );

  if (userColorIndex === -1 || targetIndex === -1) {
    return 0;
  }

  return (
    (targetIndex - userColorIndex + PLAYER_CARD_COLOR_ORDER.length) %
    PLAYER_CARD_COLOR_ORDER.length
  );
}

function waitForMinimumDuration(startedAt, minimumDurationMs) {
  const remainingMs = Math.max(0, minimumDurationMs - (Date.now() - startedAt));

  if (remainingMs === 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    window.setTimeout(resolve, remainingMs);
  });
}

function scheduleMatchSnapshotSync({
  timeoutRef,
  sessionToken,
  matchId,
  minimumSequence = 0,
  setMatch,
  enabled = true,
  delays = [750, 2000],
}) {
  if (!enabled || !sessionToken || !matchId) {
    return;
  }

  if (timeoutRef.current) {
    window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }

  let delayIndex = 0;

  const syncNext = () => {
    timeoutRef.current = window.setTimeout(async () => {
      try {
        const latestMatch = await fetchMatchSnapshot(sessionToken, matchId);
        const normalizedMatch = normalizeMatchSnapshot(latestMatch);

        if (normalizedMatch.sequence >= minimumSequence) {
          applyFreshMatch(setMatch, normalizedMatch);
        }
      } catch {}

      delayIndex += 1;

      if (delayIndex < delays.length) {
        syncNext();
      } else {
        timeoutRef.current = null;
      }
    }, delays[delayIndex]);
  };

  syncNext();
}

function countActiveHumanPlayers(players = []) {
  return players.filter((player) => !player.isBot && !player.isAbandoned).length;
}

function countActivePlayers(players = []) {
  return players.filter((player) => !player.isAbandoned).length;
}

function hasTwoPlayerMatch(match) {
  return (match?.players ?? []).length === 2;
}

function hasTwoPlayerHumanMatch(match) {
  return hasTwoPlayerMatch(match);
}

function didOpponentAbandonMatch(match, userPlayerId) {
  if (!match || !userPlayerId) {
    return false;
  }

  return (match.players ?? []).some(
    (player) =>
      !player.isBot && player.id !== userPlayerId && player.isAbandoned,
  );
}

function getLeaveActiveMatchMessage({ isPrivate, activeHumanCount, activePlayerCount }) {
  if (activePlayerCount === 2) {
    return "If you leave now, your opponent wins the match.";
  }

  if (activeHumanCount === 1) {
    return "If you leave now, the match will end and a bot will be declared the winner.";
  }

  return isPrivate
    ? "If you leave now, you will abandon the game. The match may continue with the remaining players."
    : "If you leave now, you will abandon the game. The match may continue without you.";
}

function useOpponentForfeitSnapshotSync({
  match,
  userPlayerId,
  sessionToken,
  setMatch,
  timeoutRef,
}) {
  useEffect(() => {
    if (
      !sessionToken ||
      !match?.id ||
      !userPlayerId ||
      match.phase === "finished" ||
      !hasTwoPlayerHumanMatch(match) ||
      !didOpponentAbandonMatch(match, userPlayerId)
    ) {
      return undefined;
    }

    scheduleMatchSnapshotSync({
      timeoutRef,
      sessionToken,
      matchId: match.id,
      minimumSequence: match.sequence ?? 0,
      setMatch,
      enabled: true,
      delays: [200, 600, 1500, 3500],
    });

    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [
    match?.id,
    match?.phase,
    match?.players,
    match?.sequence,
    sessionToken,
    userPlayerId,
    setMatch,
  ]);
}

function applyFreshMatch(setMatch, nextMatch) {
  if (!nextMatch) {
    setMatch(null);
    return;
  }

  setMatch((currentMatch) => {
    if (
      currentMatch?.id === nextMatch.id &&
      typeof currentMatch.sequence === "number" &&
      typeof nextMatch.sequence === "number" &&
      nextMatch.sequence < currentMatch.sequence
    ) {
      return currentMatch;
    }

    return nextMatch;
  });
}

function useBotRollingSnapshotSync({
  match,
  sessionToken,
  setMatch,
  enabled = true,
}) {
  useEffect(() => {
    if (
      !enabled ||
      !sessionToken ||
      !match?.id ||
      match.phase !== "rolling" ||
      match.dice
    ) {
      return undefined;
    }

    const activePlayer = match.players.find(
      (player) => player.id === match.currentTurnUserId,
    );

    if (!activePlayer?.isBot) {
      return undefined;
    }

    let cancelled = false;
    const timeoutIds = [1800].map((delay) =>
      window.setTimeout(async () => {
        if (cancelled) {
          return;
        }

        try {
          const latestMatch = await fetchMatchSnapshot(sessionToken, match.id);

          if (!cancelled) {
            applyFreshMatch(setMatch, normalizeMatchSnapshot(latestMatch));
          }
        } catch {}
      }, delay),
    );

    return () => {
      cancelled = true;
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    };
  }, [
    match?.currentTurnUserId,
    match?.dice,
    match?.id,
    match?.phase,
    match?.players,
    enabled,
    sessionToken,
    setMatch,
  ]);
}

function useImmediatePress(action, disabled = false) {
  const suppressNextClickRef = useRef(false);

  return {
    onPointerDown(event) {
      if (disabled || !action) {
        return;
      }

      suppressNextClickRef.current = true;
      event.preventDefault();
      event.stopPropagation();
      action();
    },
    onClick(event) {
      if (disabled || !action) {
        return;
      }

      event.stopPropagation();

      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        event.preventDefault();
        return;
      }

      action();
    },
  };
}

function initializeInteractiveMatch(liveMatch, userPlayerId) {
  const players = sortPlayersByTurnOrder(
    normalizeMatchPlayers(liveMatch.players, userPlayerId),
  );
  const turnTimer = liveMatch.turnTimer ?? 15;
  const turnEndsAt = Date.now() + turnTimer * 1000;

  return {
    ...liveMatch,
    players,
    currentPlayerIndex: 0,
    currentTurn: players[0]?.name ?? "",
    currentTurnUserId: players[0]?.id ?? "",
    consecutiveSixCount: 0,
    dice: null,
    turnTimer,
    turnEndsAt,
    phase: "rolling",
    selectableTokenIndexes: [],
    pendingNextPlayerIndex: null,
    botStalkPlans: [],
    botForcedTokenIndex: null,
    winnerId: null,
  };
}

function startPlayerTurn(match, playerIndex) {
  const turnEndsAt = Date.now() + match.turnTimer * 1000;

  return {
    ...match,
    currentPlayerIndex: playerIndex,
    currentTurn: match.players[playerIndex].name,
    currentTurnUserId: match.players[playerIndex].id,
    consecutiveSixCount:
      playerIndex === match.currentPlayerIndex
        ? (match.consecutiveSixCount ?? 0)
        : 0,
    dice: null,
    turnEndsAt,
    phase: "rolling",
    selectableTokenIndexes: [],
    pendingNextPlayerIndex: null,
    botForcedTokenIndex: null,
  };
}

function rollInteractiveMatch(match) {
  if (match.phase !== "rolling" || match.winnerId) {
    return match;
  }

  const activePlayer = match.players[match.currentPlayerIndex];
  const consecutiveSixCount = match.consecutiveSixCount ?? 0;
  const diceContext = buildDiceRollContext(match.players, match.currentPlayerIndex);
  const rollDecision = activePlayer.isBot
    ? rollBotDiceValue(
        consecutiveSixCount,
        match.players,
        match.currentPlayerIndex,
        diceContext,
        stalkPlanFor(match.botStalkPlans, match.currentPlayerIndex),
      )
    : botDiceDecision(
        rollUserDiceValue(
          consecutiveSixCount,
          match.players,
          match.currentPlayerIndex,
          diceContext,
        ),
      );
  const dice = rollDecision.dice;
  const playersAfterRoll = incrementPlayerRollStats(
    match.players,
    match.currentPlayerIndex,
    dice,
  );
  const selectableTokenIndexes = getMovableTokenIndexes(activePlayer, dice);
  const nextConsecutiveSixCount =
    dice === 6 ? (match.consecutiveSixCount ?? 0) + 1 : 0;
  const detail =
    selectableTokenIndexes.length > 0
      ? `rolled a ${dice}.`
      : `rolled a ${dice} but had no valid move.`;

  const rolledMatch = {
    ...match,
    players: playersAfterRoll,
    dice,
    consecutiveSixCount: nextConsecutiveSixCount,
    phase: selectableTokenIndexes.length === 0
      ? "advancing"
      : activePlayer.isBot
        ? "bot-moving"
        : "awaiting-move",
    selectableTokenIndexes,
    pendingNextPlayerIndex:
      selectableTokenIndexes.length > 0
        ? null
        : dice === 6
          ? match.currentPlayerIndex
          : (match.currentPlayerIndex + 1) % match.players.length,
    botStalkPlans: activePlayer.isBot
      ? upsertStalkPlan(
          match.botStalkPlans,
          match.currentPlayerIndex,
          rollDecision.stalkPlan,
        )
      : (match.botStalkPlans ?? []),
    botForcedTokenIndex:
      rollDecision.forcedTokenIndex != null &&
      selectableTokenIndexes.includes(rollDecision.forcedTokenIndex)
        ? rollDecision.forcedTokenIndex
        : null,
    turnEndsAt:
      !activePlayer.isBot && selectableTokenIndexes.length > 0
        ? Date.now() + match.turnTimer * 1000
        : match.turnEndsAt,
    events: prependMatchEvent(match.events, activePlayer.name, detail),
  };

  if (activePlayer.isBot || selectableTokenIndexes.length === 0) {
    return rolledMatch;
  }

  const forcedTokenIndex = resolveForcedAutoMoveToken(
    selectableTokenIndexes,
  );

  if (forcedTokenIndex == null) {
    return rolledMatch;
  }

  return applyTokenMove(rolledMatch, forcedTokenIndex);
}

function countAttackersOnCell(players, playerIndex, cellKey) {
  let attackers = 0;

  players.forEach((opponent, opponentIndex) => {
    if (opponentIndex === playerIndex || opponent.isAbandoned) {
      return;
    }

    const canReach = opponent.tokens.some((opponentProgress, opponentTokenIndex) => {
      if (opponentProgress < 0 || opponentProgress > MAIN_PATH_LAST_PROGRESS) {
        return false;
      }

      for (let dice = 1; dice <= 6; dice += 1) {
        if (!canMoveToken(opponentProgress, dice)) {
          continue;
        }

        if (
          getBoardCellKey(
            opponent.color,
            opponentProgress + dice,
            opponentTokenIndex,
          ) === cellKey
        ) {
          return true;
        }
      }

      return false;
    });

    if (canReach) {
      attackers += 1;
    }
  });

  return attackers;
}

function isCellThreatenedByOpponents(players, playerIndex, cellKey) {
  return countAttackersOnCell(players, playerIndex, cellKey) > 0;
}

function progressRewardMultiplier(progress) {
  const ratio = progress / FINISHED_PROGRESS;
  if (ratio < 0.25) return 1;
  if (ratio < 0.5) return 1.2;
  if (ratio < 0.75) return 1.5;
  if (ratio < 0.9) return 2;
  return 3;
}

function opponentThreatScore(players, botIndex, opponentIndex) {
  const opponent = players[opponentIndex];
  const completed = opponent.tokens.filter((p) => p === FINISHED_PROGRESS).length;
  const active = opponent.tokens.filter((p) => p >= 0);
  const avg =
    active.length === 0
      ? 0
      : active.reduce((sum, p) => sum + Math.min(p, FINISHED_PROGRESS), 0) /
        active.length;
  const nearHome = opponent.tokens.filter((p) => p >= 40).length;
  return completed * 3 + avg / 20 + nearHome * 1.5;
}

function isPackHuntHumanTable(players) {
  const active = players.filter((player) => !player.isAbandoned);
  const bots = active.filter((player) => player.isBot).length;
  const humans = active.filter((player) => !player.isBot).length;
  return bots >= 2 && humans >= 1;
}

function scoreBotMove(players, playerIndex, tokenIndex, diceValue) {
  const player = players[playerIndex];
  const currentProgress = player.tokens[tokenIndex];
  const nextProgress =
    currentProgress === -1 ? 0 : currentProgress + diceValue;
  const activePlayers = players.filter((p) => !p.isAbandoned).length;
  const twoPlayerAttackMultiplier = activePlayers === 2 ? 1.6 : 1;
  const packHuntHuman = isPackHuntHumanTable(players);

  const tokensAfterMove = [...player.tokens];
  tokensAfterMove[tokenIndex] = nextProgress;
  if (tokensAfterMove.every((progress) => progress === FINISHED_PROGRESS)) {
    return 10_000;
  }

  let immediate = 0;
  let progressScore = 0;
  let safety = 0;
  let attack = 0;
  let strategic = 0;
  let risk = 0;

  if (nextProgress === FINISHED_PROGRESS) {
    // Keep in sync with server BotRewardWeights.tokenHome (was 1200).
    immediate += 2_200;
  }

  if (
    nextProgress >= HOME_LANE_START_PROGRESS &&
    nextProgress <= HOME_LANE_LAST_PROGRESS
  ) {
    // Keep in sync with server BotRewardWeights.enterHomePath (was 300).
    immediate += 500;
  }

  const steps = currentProgress < 0 ? 1 : Math.max(0, nextProgress - currentProgress);
  progressScore +=
    steps * 12 * progressRewardMultiplier(Math.max(nextProgress, 0));

  if (currentProgress === -1 && nextProgress === 0) {
    const activeTokens = player.tokens.filter(
      (progress) => progress >= 0 && progress < FINISHED_PROGRESS,
    ).length;
    if (activeTokens === 0) immediate += 264;
    else if (activeTokens === 1) immediate += 168;
    else if (activeTokens === 2) immediate += 84;
    else immediate -= 48;
  }

  const wasThreatened =
    currentProgress >= 0 &&
    currentProgress <= MAIN_PATH_LAST_PROGRESS &&
    !SAFE_CELL_KEYS.has(getBoardCellKey(player.color, currentProgress, tokenIndex)) &&
    isCellThreatenedByOpponents(
      players,
      playerIndex,
      getBoardCellKey(player.color, currentProgress, tokenIndex),
    );

  if (nextProgress >= 0 && nextProgress <= MAIN_PATH_LAST_PROGRESS) {
    const landingKey = getBoardCellKey(player.color, nextProgress, tokenIndex);

    if (!SAFE_CELL_KEYS.has(landingKey)) {
      let capturedInEval = false;
      for (let opponentIndex = 0; opponentIndex < players.length; opponentIndex++) {
        if (opponentIndex === playerIndex || players[opponentIndex].isAbandoned || capturedInEval) {
          continue;
        }

        const opponent = players[opponentIndex];
        for (let opponentTokenIndex = 0; opponentTokenIndex < opponent.tokens.length; opponentTokenIndex++) {
          const opponentProgress = opponent.tokens[opponentTokenIndex];
          if (
            opponentProgress >= 0 &&
            opponentProgress <= MAIN_PATH_LAST_PROGRESS &&
            getBoardCellKey(
              opponent.color,
              opponentProgress,
              opponentTokenIndex,
            ) === landingKey
          ) {
            const threatBonus = opponentThreatScore(players, playerIndex, opponentIndex) * 40;
            const nearHomeBonus =
              opponentProgress >= 40 ? 180 : opponentProgress >= 25 ? 80 : 0;
            let captureValue =
              (2500 + opponentProgress * 4 + nearHomeBonus + threatBonus) *
              twoPlayerAttackMultiplier;
            if (opponent.isBot) {
              captureValue *= 0.28;
            } else if (packHuntHuman) {
              captureValue *= 1.32;
            }
            attack += captureValue;
            capturedInEval = true;
            break;
          }
        }
      }

      const attackers = countAttackersOnCell(players, playerIndex, landingKey);
      if (attackers >= 2) {
        safety -= 900;
      } else if (attackers === 1) {
        safety -= 700;
      }

      if (
        currentProgress >= 0 &&
        SAFE_CELL_KEYS.has(
          getBoardCellKey(player.color, currentProgress, tokenIndex),
        ) &&
        attackers > 0
      ) {
        safety -= 250;
      }
    } else {
      safety += 220;
      if (wasThreatened) {
        // Keep near server escapeThreat + saveThreatened.
        safety += 650;
      }
    }
  } else if (wasThreatened && nextProgress >= HOME_LANE_START_PROGRESS) {
    safety += 700;
  } else if (wasThreatened && nextProgress > currentProgress) {
    safety += 280;
  }

  // Stack / blockade hint
  const beforeStacks = countOwnStacks(player);
  const afterPlayer = {
    ...player,
    tokens: tokensAfterMove,
  };
  const afterStacks = countOwnStacks(afterPlayer);
  if (afterStacks > beforeStacks) {
    strategic += 400;
  } else if (afterStacks < beforeStacks && nextProgress !== FINISHED_PROGRESS) {
    strategic -= 150;
  }

  return immediate + progressScore + safety + attack + strategic + risk;
}

function countOwnStacks(player) {
  const counts = new Map();
  player.tokens.forEach((progress, tokenIndex) => {
    if (progress < 0 || progress > MAIN_PATH_LAST_PROGRESS) {
      return;
    }
    const key = getBoardCellKey(player.color, progress, tokenIndex);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  let stacks = 0;
  counts.forEach((count) => {
    if (count >= 2) stacks += 1;
  });
  return stacks;
}

function chooseBotToken(players, playerIndex, movableTokenIndexes, diceValue) {
  if (!movableTokenIndexes.length) {
    return 0;
  }

  if (movableTokenIndexes.length === 1) {
    return movableTokenIndexes[0];
  }

  const player = players[playerIndex];

  const isWinningMove = (tokenIndex) => {
    const currentProgress = player.tokens[tokenIndex];
    const nextProgress = currentProgress === -1 ? 0 : currentProgress + diceValue;
    const tokensAfterMove = [...player.tokens];
    tokensAfterMove[tokenIndex] = nextProgress;
    return tokensAfterMove.every((progress) => progress === FINISHED_PROGRESS);
  };

  const isHumanCaptureMove = (tokenIndex) => {
    const currentProgress = player.tokens[tokenIndex];
    const nextProgress = currentProgress === -1 ? 0 : currentProgress + diceValue;
    if (nextProgress < 0 || nextProgress > MAIN_PATH_LAST_PROGRESS) {
      return false;
    }
    const landingKey = getBoardCellKey(player.color, nextProgress, tokenIndex);
    if (SAFE_CELL_KEYS.has(landingKey)) {
      return false;
    }
    return players.some((opponent, opponentIndex) => {
      if (opponentIndex === playerIndex || opponent.isAbandoned || opponent.isBot) {
        return false;
      }
      return opponent.tokens.some((opponentProgress, opponentTokenIndex) => {
        if (opponentProgress < 0 || opponentProgress > MAIN_PATH_LAST_PROGRESS) {
          return false;
        }
        return (
          getBoardCellKey(opponent.color, opponentProgress, opponentTokenIndex) ===
          landingKey
        );
      });
    });
  };

  // Hard priority: win first, then kill real player, then best score (bot-vs-bot not forced).
  const winningMoves = movableTokenIndexes.filter(isWinningMove);
  const candidateIndexes =
    winningMoves.length > 0
      ? winningMoves
      : (() => {
          const humanCaptures = movableTokenIndexes.filter(isHumanCaptureMove);
          return humanCaptures.length > 0 ? humanCaptures : movableTokenIndexes;
        })();

  return candidateIndexes.reduce((bestTokenIndex, tokenIndex) => {
    const bestScore = scoreBotMove(
      players,
      playerIndex,
      bestTokenIndex,
      diceValue,
    );
    const candidateScore = scoreBotMove(
      players,
      playerIndex,
      tokenIndex,
      diceValue,
    );

    return candidateScore > bestScore ? tokenIndex : bestTokenIndex;
  }, candidateIndexes[0]);
}

function applyTokenMove(match, tokenIndex) {
  const activePlayer = match.players[match.currentPlayerIndex];
  const diceValue = match.dice ?? 1;
  const players = match.players.map((player) => ({
    ...player,
    tokens: [...player.tokens],
  }));
  const activeTokens = players[match.currentPlayerIndex].tokens;
  const currentProgress = activeTokens[tokenIndex];
  const nextProgress = currentProgress === -1 ? 0 : currentProgress + diceValue;

  activeTokens[tokenIndex] = nextProgress;

  const capturedPlayers = [];

  if (nextProgress >= 0 && nextProgress <= MAIN_PATH_LAST_PROGRESS) {
    const landingCellKey = getBoardCellKey(
      activePlayer.color,
      nextProgress,
      tokenIndex,
    );

    if (!SAFE_CELL_KEYS.has(landingCellKey)) {
      let captured = false;
      for (let pIdx = 0; pIdx < players.length; pIdx++) {
        if (pIdx === match.currentPlayerIndex || captured) {
          continue;
        }

        const player = players[pIdx];
        const tokens = [...player.tokens];
        for (let otherTokenIndex = 0; otherTokenIndex < tokens.length; otherTokenIndex++) {
          const progress = tokens[otherTokenIndex];
          if (progress >= 0 && progress <= MAIN_PATH_LAST_PROGRESS) {
            if (
              getBoardCellKey(player.color, progress, otherTokenIndex) ===
              landingCellKey
            ) {
              tokens[otherTokenIndex] = -1;
              capturedPlayers.push(player.name);
              captured = true;
              break;
            }
          }
        }
        if (captured) {
          player.tokens = tokens;
        }
      }
    }
  }

  const movedOutOfYard = currentProgress === -1 && nextProgress === 0;
  const reachedHome = nextProgress === FINISHED_PROGRESS;
  const hasWon = players[match.currentPlayerIndex].tokens.every(
    (progress) => progress === FINISHED_PROGRESS,
  );

  let detail = movedOutOfYard
    ? `rolled a ${diceValue} and opened token ${tokenIndex + 1}.`
    : `rolled a ${diceValue} and moved token ${tokenIndex + 1}.`;

  if (capturedPlayers.length > 0) {
    detail = `${detail} Captured ${capturedPlayers.join(", ")}.`;
  }

  if (reachedHome) {
    detail = `${detail} Token ${tokenIndex + 1} reached home.`;
  }

  const nextPlayerIndex =
    diceValue === 6 || capturedPlayers.length > 0 || reachedHome
      ? match.currentPlayerIndex
      : (match.currentPlayerIndex + 1) % players.length;

  return {
    ...match,
    players,
    currentTurn: activePlayer.name,
    currentTurnUserId: activePlayer.id,
    phase: hasWon ? "finished" : "advancing",
    pendingNextPlayerIndex: hasWon ? null : nextPlayerIndex,
    selectableTokenIndexes: [],
    botForcedTokenIndex: null,
    winnerId: hasWon ? activePlayer.id : null,
    sequence: match.sequence + 1,
    events: prependMatchEvent(match.events, activePlayer.name, detail),
  };
}

function clonePlayersForBoard(players) {
  return players.map((player) => ({
    ...player,
    tokens: [...player.tokens],
  }));
}

function sameBoardTokenState(leftPlayers, rightPlayers) {
  if (leftPlayers.length !== rightPlayers.length) {
    return false;
  }

  return leftPlayers.every((player, playerIndex) => {
    const rightPlayer = rightPlayers[playerIndex];

    if (
      player.id !== rightPlayer.id ||
      player.tokens.length !== rightPlayer.tokens.length
    ) {
      return false;
    }

    return player.tokens.every(
      (tokenProgress, tokenIndex) =>
        tokenProgress === rightPlayer.tokens[tokenIndex],
    );
  });
}

function buildTokenAnimationFrames(previousPlayers, nextPlayers) {
  const differences = [];

  previousPlayers.forEach((player, playerIndex) => {
    player.tokens.forEach((progress, tokenIndex) => {
      const nextProgress = nextPlayers[playerIndex]?.tokens[tokenIndex];

      if (nextProgress !== progress) {
        differences.push({
          playerIndex,
          tokenIndex,
          from: progress,
          to: nextProgress,
        });
      }
    });
  });

  const movedToken = differences.find(
    (difference) =>
      typeof difference.to === "number" &&
      typeof difference.from === "number" &&
      difference.to > difference.from,
  );

  if (!movedToken) {
    return [clonePlayersForBoard(nextPlayers)];
  }

  const stepValues = [];

  if (movedToken.from === -1) {
    for (let progress = 0; progress <= movedToken.to; progress += 1) {
      stepValues.push(progress);
    }
  } else {
    for (
      let progress = movedToken.from + 1;
      progress <= movedToken.to;
      progress += 1
    ) {
      stepValues.push(progress);
    }
  }

  if (stepValues.length <= 1) {
    return [clonePlayersForBoard(nextPlayers)];
  }

  return stepValues.map((stepValue, frameIndex) => {
    if (frameIndex === stepValues.length - 1) {
      return clonePlayersForBoard(nextPlayers);
    }

    const framePlayers = clonePlayersForBoard(previousPlayers);
    framePlayers[movedToken.playerIndex].tokens[movedToken.tokenIndex] =
      stepValue;
    return framePlayers;
  });
}

function buildCapturedTokenAnimations(previousPlayers, nextPlayers) {
  const animations = [];

  previousPlayers.forEach((player, playerIndex) => {
    player.tokens.forEach((progress, tokenIndex) => {
      const nextProgress = nextPlayers[playerIndex]?.tokens[tokenIndex];

      if (progress < 0 || nextProgress !== -1) {
        return;
      }

      const anchorPositions = [];

      for (let currentProgress = progress; currentProgress >= 0; currentProgress -= 1) {
        const [row, col] = resolveTokenCell(player.color, currentProgress, tokenIndex);
        anchorPositions.push(getCellCenterPercent(row, col));
      }

      anchorPositions.push(getYardSlotCenterPercent(player.color, tokenIndex));

      animations.push({
        id: `${player.id}-${tokenIndex}`,
        color: player.color,
        positions: samplePathPositions(anchorPositions),
      });
    });
  });

  return animations;
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatCompactNumber(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  return Math.round(num).toLocaleString("en-IN");
}

function formatCountdown(totalMilliseconds) {
  const safeMilliseconds = Math.max(0, totalMilliseconds);
  const totalSeconds = Math.ceil(safeMilliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function buildRuntimeAppState(baseAppState, session, wallet) {
  return {
    ...baseAppState,
    profile: {
      ...baseAppState.profile,
      id: session?.userId ?? baseAppState.profile.id,
      displayName: session?.displayName ?? baseAppState.profile.displayName,
    },
    wallet: wallet ?? baseAppState.wallet,
    history: wallet?.history ?? baseAppState.history,
  };
}

function useSoundUnlock() {
  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const unlockSound = () => {
      soundController.ensureContext();
      soundController.resumeLobbyMusicIfNeeded();
    };

    window.addEventListener("pointerdown", unlockSound, { passive: true });
    window.addEventListener("keydown", unlockSound);

    return () => {
      window.removeEventListener("pointerdown", unlockSound);
      window.removeEventListener("keydown", unlockSound);
    };
  }, []);
}

function useSoundSetting() {
  const [isSoundOn, setIsSoundOn] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }

    return window.localStorage.getItem("ludo-sound-muted") !== "true";
  });

  useEffect(() => {
    soundController.setMuted(!isSoundOn);

    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        "ludo-sound-muted",
        isSoundOn ? "false" : "true",
      );
    }
  }, [isSoundOn]);

  return [isSoundOn, setIsSoundOn];
}

function useLobbyBackgroundMusic(shouldPlay) {
  useEffect(() => {
    soundController.setLobbyMusicActive(shouldPlay);

    return () => {
      soundController.setLobbyMusicActive(false);
    };
  }, [shouldPlay]);
}

function useGlobalButtonClickSound() {
  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const handlePointerDown = (event) => {
      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      const button = target.closest("button");

      if (!button || button.disabled || button.dataset.soundSkip === "true") {
        return;
      }

      if (button.closest(".ludo-board-frame")) {
        return;
      }

      soundController.click();
    };

    window.addEventListener("pointerdown", handlePointerDown, true);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, []);
}

function snapshotPlayersForSound(players = []) {
  return players.map((player) => ({
    id: player.id,
    tokens: [...player.tokens],
  }));
}

function getActiveTurnPlayerId(match) {
  return (
    match?.currentTurnUserId ??
    match?.players?.[match.currentPlayerIndex ?? 0]?.id ??
    null
  );
}

function hasNewHomeArrival(previousPlayers = [], nextPlayers = []) {
  return nextPlayers.some((player, playerIndex) =>
    player.tokens.some((progress, tokenIndex) => {
      const previousProgress =
        previousPlayers[playerIndex]?.tokens?.[tokenIndex] ?? null;

      return (
        previousProgress !== FINISHED_PROGRESS && progress === FINISHED_PROGRESS
      );
    }),
  );
}

function moveLandsOnStarCell(previousPlayers = [], nextPlayers = []) {
  return nextPlayers.some((player, playerIndex) => {
    const previousPlayer = previousPlayers[playerIndex];
    if (!previousPlayer || previousPlayer.id !== player.id) {
      return false;
    }

    return player.tokens.some((progress, tokenIndex) => {
      const previousProgress = previousPlayer.tokens[tokenIndex];
      if (previousProgress === progress || typeof progress !== "number") {
        return false;
      }

      // Only forward moves (or leaving the yard) can land on a star.
      if (
        typeof previousProgress === "number" &&
        previousProgress >= 0 &&
        progress < previousProgress
      ) {
        return false;
      }

      if (progress < 0) {
        return false;
      }

      const cellKey = getBoardCellKey(player.color, progress, tokenIndex);
      return Object.prototype.hasOwnProperty.call(STAR_SAFE_CELLS, cellKey);
    });
  });
}

function useGameplayTransitionSounds(match) {
  const previousStateRef = useRef(null);

  useEffect(() => {
    if (!match?.players?.length) {
      previousStateRef.current = null;
      return;
    }

    const activePlayerId = getActiveTurnPlayerId(match);
    const nextState = {
      activePlayerId,
      phase: match.phase,
      dice: match.dice ?? null,
      players: snapshotPlayersForSound(match.players),
    };
    const previousState = previousStateRef.current;

    if (previousState) {
      if (
        activePlayerId &&
        previousState.activePlayerId &&
        activePlayerId !== previousState.activePlayerId
      ) {
        soundController.turnChange();
      }

      if (match.dice != null && previousState.dice !== match.dice) {
        const roller = match.players?.find(
          (player) => player.id === getActiveTurnPlayerId(match),
        );
        // Bot/opponent rolls already play the dice-rolling clip once.
        if (!roller?.isBot) {
          soundController.diceRoll();
        }
      }

      if (hasNewHomeArrival(previousState.players, nextState.players)) {
        soundController.homeArrival();
      }
    }

    previousStateRef.current = nextState;
  }, [
    match?.phase,
    match?.sequence,
    match?.currentPlayerIndex,
    match?.currentTurnUserId,
    match?.players,
  ]);
}

function useTurnWarningSound({ match, now, userPlayerId }) {
  const lastTickSecondRef = useRef(null);

  useEffect(() => {
    if (!match || !userPlayerId || match.phase === "finished") {
      lastTickSecondRef.current = null;
      return;
    }

    const deadlineTime = match.turnDeadlineAt
      ? new Date(match.turnDeadlineAt).getTime()
      : (match.turnEndsAt ?? null);
    const isUserTurn = getActiveTurnPlayerId(match) === userPlayerId;

    if (!deadlineTime || !isUserTurn) {
      lastTickSecondRef.current = null;
      return;
    }

    const remainingSeconds = Math.ceil((deadlineTime - now) / 1000);

    if (
      remainingSeconds >= 1 &&
      remainingSeconds <= TURN_WARNING_THRESHOLD_SECONDS
    ) {
      if (lastTickSecondRef.current !== remainingSeconds) {
        soundController.tick();
        lastTickSecondRef.current = remainingSeconds;
      }
      return;
    }

    lastTickSecondRef.current = null;
  }, [match, now, userPlayerId]);
}

function useMatchResultSound(match, userPlayerId) {
  const handledMatchIdRef = useRef(null);

  useEffect(() => {
    if (
      !match?.id ||
      match.phase !== "finished" ||
      !match.winnerId ||
      !userPlayerId
    ) {
      return undefined;
    }

    if (handledMatchIdRef.current === match.id) {
      return undefined;
    }

    handledMatchIdRef.current = match.id;

    if (match.winnerId === userPlayerId) {
      soundController.matchWin();
    } else {
      soundController.matchLose();
    }

    return undefined;
  }, [match?.id, match?.phase, match?.winnerId, userPlayerId]);
}

function normalizePrivateRoomState(room) {
  if (!room) {
    return null;
  }

  return {
    roomId: room.roomId,
    roomCode: room.roomCode,
    roomName: room.roomName,
    status: room.status?.toLowerCase?.() ?? "waiting",
    entryFee: room.entryFee,
    maxPlayers: room.maxPlayers,
    occupiedSeats: room.occupiedSeats,
    hostUserId: room.hostUserId,
    hostDisplayName: room.hostDisplayName,
    members: room.members ?? [],
    match: room.match ? normalizeMatchSnapshot(room.match) : null,
    websocketPath: room.websocketPath ?? null,
  };
}

function useHydratedGuestAppState(baseAppState) {
  const [session, setSession] = useState(null);
  const [wallet, setWallet] = useState(baseAppState.wallet);
  const [accessMessage, setAccessMessage] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function hydrateGuestState() {
      try {
        const activeSession = await ensureGuestSession(
          baseAppState.profile.displayName,
        );

        if (cancelled) {
          return;
        }

        setSession(activeSession);
        setAccessMessage("");

        try {
          const walletOverview = await fetchWalletOverview(
            activeSession.sessionToken,
          );

          if (!cancelled) {
            setWallet(normalizeWalletResponse(walletOverview));
          }
        } catch {}
      } catch (error) {
        if (!cancelled && error.message === OPERATOR_PLATFORM_ACCESS_MESSAGE) {
          setAccessMessage(OPERATOR_PLATFORM_ACCESS_MESSAGE);
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    hydrateGuestState();

    return () => {
      cancelled = true;
    };
  }, [baseAppState.profile.displayName]);

  const hydratedAppState = useMemo(
    () => buildRuntimeAppState(baseAppState, session, wallet),
    [baseAppState, session, wallet],
  );

  return {
    appState: hydratedAppState,
    accessMessage,
    isBootstrapping,
  };
}

function pickSafeStar(color) {
  return SAFE_STAR_ASSETS[color] ?? SAFE_STAR_ASSETS.red;
}

function getZoneColor(row, col) {
  if (row <= 5 && col <= 5) return "red";
  if (row <= 5 && col >= 9) return "green";
  if (row >= 9 && col >= 9) return "yellow";
  if (row >= 9 && col <= 5) return "blue";
  return null;
}

function AppFrame({ screenClassName, backdrop, children, overlay = null }) {
  return (
    <main className="viewport-shell">
      <div className={`portrait-device ${screenClassName}`}>
        {backdrop}
        <div className="screen-content-shell">{children}</div>
        {overlay}
      </div>
    </main>
  );
}

function GameBackdrop() {
  return (
    <div
      className="screen-background-shell game-background-shell"
      aria-hidden="true"
    />
  );
}

function UtilitySheet({
  isOpen,
  onClose,
  onSelectPanel,
  onStartMode,
  hideLocalMatch = false,
}) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="utility-sheet-scrim" role="presentation" onClick={onClose}>
      <aside
        className="utility-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Utilities"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="utility-sheet-header">
          <span>Quick Access</span>
          <button type="button" className="utility-close" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="utility-grid">
          <button type="button" onClick={() => onSelectPanel("menu")}>
            Home
          </button>
          <button type="button" onClick={() => onStartMode("online2")}>
            2 Player
          </button>
          <button type="button" onClick={() => onStartMode("online4")}>
            4 Player
          </button>
        </div>
      </aside>
    </div>
  );
}

function CloseIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="-0.5 0 25 25"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M3 21.32L21 3.32001"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 3.32001L21 21.32"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HistoryIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M12 8V12L14.5 14.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.60423 5.60423L5.0739 5.0739V5.0739L5.60423 5.60423ZM4.33785 6.87061L3.58786 6.87438C3.58992 7.28564 3.92281 7.61853 4.33408 7.6206L4.33785 6.87061ZM6.87963 7.63339C7.29384 7.63547 7.63131 7.30138 7.63339 6.88717C7.63547 6.47296 7.30138 6.13549 6.88717 6.13341L6.87963 7.63339ZM5.07505 4.32129C5.07296 3.90708 4.7355 3.57298 4.32129 3.57506C3.90708 3.57715 3.57298 3.91462 3.57507 4.32882L5.07505 4.32129ZM3.75 12C3.75 11.5858 3.41421 11.25 3 11.25C2.58579 11.25 2.25 11.5858 2.25 12H3.75ZM16.8755 20.4452C17.2341 20.2378 17.3566 19.779 17.1492 19.4204C16.9418 19.0619 16.483 18.9393 16.1245 19.1468L16.8755 20.4452ZM19.1468 16.1245C18.9393 16.483 19.0619 16.9418 19.4204 17.1492C19.779 17.3566 20.2378 17.2341 20.4452 16.8755L19.1468 16.1245ZM5.14033 5.07126C4.84598 5.36269 4.84361 5.83756 5.13505 6.13191C5.42648 6.42626 5.90134 6.42862 6.19569 6.13719L5.14033 5.07126ZM18.8623 5.13786C15.0421 1.31766 8.86882 1.27898 5.0739 5.0739L6.13456 6.13456C9.33366 2.93545 14.5572 2.95404 17.8017 6.19852L18.8623 5.13786ZM5.0739 5.0739L3.80752 6.34028L4.86818 7.40094L6.13456 6.13456L5.0739 5.0739ZM4.33408 7.6206L6.87963 7.63339L6.88717 6.13341L4.34162 6.12062L4.33408 7.6206ZM5.08784 6.86684L5.07505 4.32129L3.57507 4.32882L3.58786 6.87438L5.08784 6.86684ZM12 3.75C16.5563 3.75 20.25 7.44365 20.25 12H21.75C21.75 6.61522 17.3848 2.25 12 2.25V3.75ZM12 20.25C7.44365 20.25 3.75 16.5563 3.75 12H2.25C2.25 17.3848 6.61522 21.75 12 21.75V20.25ZM16.1245 19.1468C14.9118 19.8483 13.5039 20.25 12 20.25V21.75C13.7747 21.75 15.4407 21.2752 16.8755 20.4452L16.1245 19.1468ZM20.25 12C20.25 13.5039 19.8483 14.9118 19.1468 16.1245L20.4452 16.8755C21.2752 15.4407 21.75 13.7747 21.75 12H20.25ZM6.19569 6.13719C7.68707 4.66059 9.73646 3.75 12 3.75V2.25C9.32542 2.25 6.90113 3.32791 5.14033 5.07126L6.19569 6.13719Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MenuIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M4 6H20M4 12H20M4 18H20"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CoinChipIcon({ className = "" }) {
  return (
    <img
      src="/assets/coin-chip.webp"
      alt=""
      aria-hidden="true"
      className={`coin-chip-asset ${className}`.trim()}
      width={256}
      height={256}
      draggable={false}
    />
  );
}

function WalletIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M714.666667 597.333333a32 32 0 1 1 64 0 32 32 0 0 1-64 0z m-64 0a96 96 0 1 0 192 0 96 96 0 0 0-192 0z"
        fill="currentColor"
      />
      <path
        d="M53.333333 554.666667v-85.333334c0-79.530667-0.042667-142.421333 6.528-191.573333 6.741333-50.005333 20.906667-90.453333 52.864-122.368 31.914667-31.957333 72.362667-46.122667 122.410667-52.864C284.16 96 347.136 96 426.666667 96h170.666666c37.632 0 62.72-0.256 84.053334 5.461333a160 160 0 0 1 113.152 113.109334c4.053333 15.189333 5.034667 32.256 5.290666 54.357333 9.728 0.682667 18.901333 1.536 27.562667 2.688 38.4 5.162667 70.698667 16.213333 96.426667 41.941333 25.642667 25.685333 36.693333 58.026667 41.898666 96.426667 5.034667 37.461333 4.949333 85.248 4.949334 144.682667v85.333333c0 59.434667 0.085333 107.221333-4.949334 144.725333-5.162667 38.4-16.213333 70.698667-41.941333 96.426667-25.685333 25.642667-58.026667 36.693333-96.426667 41.898667-37.461333 5.034667-85.248 4.949333-144.682666 4.949333h-256c-79.530667 0-142.421333 0.042667-191.573334-6.528-50.005333-6.741333-90.453333-20.906667-122.368-52.864-31.957333-31.914667-46.122667-72.405333-52.864-122.410667C53.333333 697.173333 53.333333 634.197333 53.333333 554.666667z m64 0c0 81.365333 0.085333 139.136 5.973334 182.997333 5.76 42.922667 16.597333 67.669333 34.645333 85.717333 18.048 18.048 42.794667 28.885333 85.717333 34.645334 43.861333 5.930667 101.632 5.973333 182.997334 5.973333h256c61.226667 0 103.936-0.085333 136.149333-4.437333 31.317333-4.181333 47.914667-11.861333 59.733333-23.68 11.818667-11.818667 19.498667-28.416 23.68-59.733334 4.352-32.213333 4.437333-74.922667 4.437334-136.149333v-85.333333c0-61.226667-0.085333-103.936-4.437334-136.149334-4.181333-31.317333-11.861333-47.914667-23.68-59.733333-11.818667-11.818667-28.416-19.498667-59.733333-23.722667-32.213333-4.309333-74.922667-4.394667-136.149333-4.394666h-256a32 32 0 0 1 0-64h256c18.858667 0 36.565333 0.042667 53.12 0.213333-0.298667-18.688-1.024-28.032-3.072-35.712a96 96 0 0 0-67.882667-67.84c-11.178667-3.029333-25.770667-3.328-67.498667-3.328h-170.666666c-81.365333 0-139.136 0.042667-183.04 5.973333-42.88 5.76-67.626667 16.597333-85.674667 34.645334-18.048 18.048-28.885333 42.794667-34.645333 85.717333C117.333333 330.197333 117.333333 387.968 117.333333 469.333333v85.333334z"
        fill="currentColor"
      />
    </svg>
  );
}

function SettingIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 1024 1024"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        fill="currentColor"
        d="M600.704 64a32 32 0 0 1 30.464 22.208l35.2 109.376c14.784 7.232 28.928 15.36 42.432 24.512l112.384-24.192a32 32 0 0 1 34.432 15.36L944.32 364.8a32 32 0 0 1-4.032 37.504l-77.12 85.12a357.12 357.12 0 0 1 0 49.024l77.12 85.248a32 32 0 0 1 4.032 37.504l-88.704 153.6a32 32 0 0 1-34.432 15.296L708.8 803.904c-13.44 9.088-27.648 17.28-42.368 24.512l-35.264 109.376A32 32 0 0 1 600.704 960H423.296a32 32 0 0 1-30.464-22.208L357.696 828.48a351.616 351.616 0 0 1-42.56-24.64l-112.32 24.256a32 32 0 0 1-34.432-15.36L79.68 659.2a32 32 0 0 1 4.032-37.504l77.12-85.248a357.12 357.12 0 0 1 0-48.896l-77.12-85.248A32 32 0 0 1 79.68 364.8l88.704-153.6a32 32 0 0 1 34.432-15.296l112.32 24.256c13.568-9.152 27.776-17.408 42.56-24.64l35.2-109.312A32 32 0 0 1 423.232 64H600.64zm-23.424 64H446.72l-36.352 113.088-24.512 11.968a294.113 294.113 0 0 0-34.816 20.096l-22.656 15.36-116.224-25.088-65.28 113.152 79.68 88.192-1.92 27.136a293.12 293.12 0 0 0 0 40.192l1.92 27.136-79.808 88.192 65.344 113.152 116.224-25.024 22.656 15.296a294.113 294.113 0 0 0 34.816 20.096l24.512 11.968L446.72 896h130.688l36.48-113.152 24.448-11.904a288.282 288.282 0 0 0 34.752-20.096l22.592-15.296 116.288 25.024 65.28-113.152-79.744-88.192 1.92-27.136a293.12 293.12 0 0 0 0-40.256l-1.92-27.136 79.808-88.128-65.344-113.152-116.288 24.96-22.592-15.232a287.616 287.616 0 0 0-34.752-20.096l-24.448-11.904L577.344 128zM512 320a192 192 0 1 1 0 384 192 192 0 0 1 0-384zm0 64a128 128 0 1 0 0 256 128 128 0 0 0 0-256z"
      />
    </svg>
  );
}

function NotificationsIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M427.68,351.43C402,320,383.87,304,383.87,217.35,383.87,138,343.35,109.73,310,96c-4.43-1.82-8.6-6-9.95-10.55C294.2,65.54,277.8,48,256,48S217.79,65.55,212,85.47c-1.35,4.6-5.52,8.71-9.95,10.53-33.39,13.75-73.87,41.92-73.87,121.35C128.13,304,110,320,84.32,351.43,73.68,364.45,83,384,101.61,384H410.49C429,384,438.26,364.39,427.68,351.43Z"
        style={{
          fill: "none",
          stroke: "currentColor",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          strokeWidth: "36px",
        }}
      />
      <path
        d="M320,384v16a64,64,0,0,1-128,0V384"
        style={{
          fill: "none",
          stroke: "currentColor",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          strokeWidth: "36px",
        }}
      />
    </svg>
  );
}

function HeaderActionButton({
  icon,
  iconSrc,
  label,
  onClick,
  className = "",
  width,
  height,
}) {
  return (
    <button
      type="button"
      className={`main-header-action ${className}`.trim()}
      onClick={onClick}
      aria-label={label}
      disabled={!onClick}
    >
      {icon ? (
        icon
      ) : (
        <img
          src={iconSrc}
          alt=""
          width={width}
          height={height}
          draggable={false}
        />
      )}
    </button>
  );
}

const PROFILE_AVATAR_STORAGE_KEY = "ludo-profile-avatar-id";
const PROFILE_AVATAR_CHANGE_EVENT = "ludo-profile-avatar-changed";
const DEFAULT_USER_AVATAR_ID = "leo";

const LOBBY_OPPONENT_AVATARS = [
  {
    id: "leo",
    label: "Leo",
    src: "/assets/avatars/leo.webp",
  },
  {
    id: "maya",
    label: "Maya",
    src: "/assets/avatars/maya.webp",
  },
  {
    id: "dev",
    label: "Dev",
    src: "/assets/avatars/dev.webp",
  },
  {
    id: "zara",
    label: "Zara",
    src: "/assets/avatars/zara.webp",
  },
  {
    id: "sam",
    label: "Sam",
    src: "/assets/avatars/sam.webp",
  },
  {
    id: "rohan",
    label: "Rohan",
    src: "/assets/avatars/rohan.webp",
  },
];

const USER_PROFILE_AVATAR_OPTIONS = LOBBY_OPPONENT_AVATARS;

const USER_PROFILE_AVATAR_MAP = new Map(
  USER_PROFILE_AVATAR_OPTIONS.map((option) => [option.id, option]),
);

function resolveUserAvatarOption(avatarId) {
  return (
    USER_PROFILE_AVATAR_MAP.get(avatarId) ?? USER_PROFILE_AVATAR_OPTIONS[0]
  );
}

function subscribeProfileAvatar(callback) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleChange = () => callback();
  window.addEventListener("storage", handleChange);
  window.addEventListener(PROFILE_AVATAR_CHANGE_EVENT, handleChange);

  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(PROFILE_AVATAR_CHANGE_EVENT, handleChange);
  };
}

function getProfileAvatarSnapshot() {
  if (typeof window === "undefined") {
    return DEFAULT_USER_AVATAR_ID;
  }

  try {
    const stored = window.localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY);
    return stored && USER_PROFILE_AVATAR_MAP.has(stored)
      ? stored
      : DEFAULT_USER_AVATAR_ID;
  } catch {
    return DEFAULT_USER_AVATAR_ID;
  }
}

function getServerProfileAvatarSnapshot() {
  return DEFAULT_USER_AVATAR_ID;
}

function useSelectedProfileAvatar() {
  const selectedAvatarId = useSyncExternalStore(
    subscribeProfileAvatar,
    getProfileAvatarSnapshot,
    getServerProfileAvatarSnapshot,
  );

  const setSelectedAvatarId = useCallback((nextAvatarId) => {
    const resolvedId = USER_PROFILE_AVATAR_MAP.has(nextAvatarId)
      ? nextAvatarId
      : DEFAULT_USER_AVATAR_ID;

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, resolvedId);
      } catch {}
      window.dispatchEvent(new CustomEvent(PROFILE_AVATAR_CHANGE_EVENT));
    }
  }, []);

  return [selectedAvatarId, setSelectedAvatarId];
}

function hashLobbySeed(seed) {
  const text = String(seed || "lobby");
  let hash = 2166136261;

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function rotateLobbyAvatars(seed, slotIndex) {
  const total = LOBBY_OPPONENT_AVATARS.length;
  const startOffset =
    (hashLobbySeed(`${seed}:${slotIndex}`) + slotIndex * 2) % total;

  return Array.from(
    { length: total },
    (_, index) => LOBBY_OPPONENT_AVATARS[(startOffset + index) % total],
  );
}

function selectMatchedLobbyAvatar(orderedAvatars) {
  return orderedAvatars[1] ?? orderedAvatars[0];
}

function resolveOpponentAvatarOption(seed, slotIndex = 0) {
  return selectMatchedLobbyAvatar(rotateLobbyAvatars(seed, slotIndex));
}

function LobbyAvatarRound({ avatar, alt = "" }) {
  return (
    <span className="lobby-slot-avatar-circle">
      <img
        src={avatar.src}
        alt={alt}
        width={256}
        height={256}
        draggable={false}
      />
    </span>
  );
}

function UserProfileAvatar({
  avatarId,
  displayName = "Guest Player",
  className = "",
}) {
  const option = resolveUserAvatarOption(avatarId);

  return (
    <span className={`user-profile-custom-avatar ${className}`.trim()}>
      <LobbyAvatarRound avatar={option} alt={`${displayName} profile`} />
    </span>
  );
}

function ProfileAvatarPickerDialog({
  isOpen,
  displayName = "Guest Player",
  selectedAvatarId,
  onSelectAvatar,
  onClose,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const activeOption = resolveUserAvatarOption(selectedAvatarId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) {
      return undefined;
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    // Fallback light-dismiss for browsers lacking native closedby="any" support.
    let cleanupFallback = null;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutsideDialog = (event) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      const handlePointerDown = (event) => {
        pressedOutside = isOutsideDialog(event);
      };
      const handlePointerUp = (event) => {
        if (pressedOutside && isOutsideDialog(event)) {
          onClose();
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
      };
    }

    return () => {
      cleanupFallback?.();
      if (dialog.open) {
        dialog.returnValue = "";
        dialog.close();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="profile-avatar-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
    >
      <div className="profile-avatar-card">
        <header className="profile-avatar-header">
          <div>
            <span className="panel-label">Profile Icon</span>
            <h1 id={titleId} className="profile-avatar-title">
              Choose Avatar
            </h1>
          </div>
          <button
            type="button"
            className="home-room-modal-close"
            onClick={onClose}
            aria-label="Close profile icon picker"
            autoFocus
          >
            <CloseIcon />
          </button>
        </header>

        <div className="profile-avatar-preview">
          <div className="profile-avatar-preview-badge">
            <UserProfileAvatar
              avatarId={activeOption.id}
              displayName={displayName}
              className="profile-avatar-preview-img"
            />
          </div>
          <div className="profile-avatar-preview-copy">
            <strong>{displayName}</strong>
            <span>Selected icon: {activeOption.label}</span>
          </div>
        </div>

        <div className="profile-avatar-grid" role="group" aria-label="Profile icons">
          {USER_PROFILE_AVATAR_OPTIONS.map((option) => {
            const isSelected = option.id === activeOption.id;

            return (
              <button
                key={option.id}
                type="button"
                className={`profile-avatar-option ${isSelected ? "is-selected" : ""}`}
                aria-pressed={isSelected}
                onClick={() => onSelectAvatar(option.id)}
              >
                <span className="profile-avatar-option-thumb">
                  <UserProfileAvatar
                    avatarId={option.id}
                    displayName={option.label}
                    className="profile-avatar-option-visual"
                  />
                  {isSelected ? (
                    <span className="profile-avatar-check" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </span>
                <span className="profile-avatar-option-label">
                  {option.label}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="profile-avatar-done-button"
          onClick={onClose}
        >
          Done
        </button>
      </div>
    </dialog>
  );
}

function MainHeader({
  profile,
  wallet,
  onOpenWallet,
  onNotifications,
  onUtilities,
}) {
  const displayName = profile?.displayName || "Guest Player";
  const [selectedAvatarId, setSelectedAvatarId] = useSelectedProfileAvatar();
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  return (
    <>
      <header className="main-header-bar">
        <button
          type="button"
          className="main-header-avatar-trigger"
          onClick={() => setIsAvatarPickerOpen(true)}
          aria-label={`Change profile icon for ${displayName}`}
        >
          <div className="main-header-avatar-shell">
            <UserProfileAvatar
              avatarId={selectedAvatarId}
              displayName={displayName}
              className="main-header-avatar"
            />
          </div>
        </button>

        <strong className="main-header-name">{displayName}</strong>

        <button
          type="button"
          className="main-header-wallet"
          onClick={onOpenWallet}
          aria-label={`Open wallet. Balance ${formatCompactNumber(wallet.availableBalance)}`}
          disabled={!onOpenWallet}
        >
          <span className="main-header-wallet-icon" aria-hidden="true">
            <WalletIcon />
          </span>
          <span className="main-header-wallet-value">
            {formatCompactNumber(wallet.availableBalance)}
          </span>
        </button>

        <HeaderActionButton
          icon={<NotificationsIcon />}
          label="Open notifications"
          onClick={onNotifications}
          className="main-header-action-bell"
        />
        {onUtilities ? (
          <HeaderActionButton
            icon={<SettingIcon />}
            label="Open settings"
            onClick={onUtilities}
            className="is-settings"
          />
        ) : null}
      </header>

      <ProfileAvatarPickerDialog
        isOpen={isAvatarPickerOpen}
        displayName={displayName}
        selectedAvatarId={selectedAvatarId}
        onSelectAvatar={setSelectedAvatarId}
        onClose={() => setIsAvatarPickerOpen(false)}
      />
    </>
  );
}

function MenuHeader({
  profile,
  wallet,
  onOpenWallet,
  onUtilities,
  onNotifications,
}) {
  return (
    <MainHeader
      profile={profile}
      wallet={wallet}
      onOpenWallet={onOpenWallet}
      onNotifications={onNotifications}
      onUtilities={onUtilities}
    />
  );
}

function RoomPlayerCountPicker({ value, onChange, disabled = false }) {
  const labelId = useId();
  return (
    <div className="private-room-field">
      <span id={labelId}>Game size</span>
      <div className="private-room-toggle" role="group" aria-labelledby={labelId}>
        {[2, 4].map((count) => (
          <button
            key={count}
            type="button"
            className={value === count ? "is-active" : ""}
            aria-pressed={value === count}
            disabled={disabled}
            onClick={() => onChange(count)}
          >
            {count} Players
          </button>
        ))}
      </div>
    </div>
  );
}

function FriendsRoomModal({
  isOpen,
  activeTab,
  roomName,
  displayName,
  maxPlayers,
  onMaxPlayersChange,
  roomCode,
  statusMessage = "",
  isSubmitting = false,
  onClose,
  onChangeTab,
  onRoomNameChange,
  onDisplayNameChange,
  onRoomCodeChange,
  onSubmitCreate,
  onSubmitJoin,
}) {
  const isCreate = activeTab === "create";

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="home-room-modal-scrim"
      role="presentation"
      onClick={onClose}
    >
      <aside
        className="home-room-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Play with friends"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="home-room-modal-header">
          <div>
            <span className="panel-label">Play With Friends</span>
            <strong>Private Table</strong>
          </div>
          <button
            type="button"
            className="home-room-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="private-room-toggle home-room-modal-toggle">
          <button
            type="button"
            className={isCreate ? "is-active" : ""}
            onClick={() => onChangeTab("create")}
          >
            Create Room
          </button>
          <button
            type="button"
            className={!isCreate ? "is-active" : ""}
            onClick={() => onChangeTab("join")}
          >
            Join Room
          </button>
        </div>

        {statusMessage ? (
          <div className="home-room-modal-status">{statusMessage}</div>
        ) : null}

        {isCreate ? (
          <form
            className="private-room-form home-room-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmitCreate();
            }}
          >
            <RoomPlayerCountPicker value={maxPlayers} onChange={onMaxPlayersChange} disabled={isSubmitting} />
            <label className="private-room-field">
              <span>Room Name</span>
              <input
                type="text"
                value={roomName}
                onChange={(event) => onRoomNameChange(event.target.value)}
                placeholder="Weekend Table"
                maxLength={32}
              />
            </label>

            <label className="private-room-field">
              <span>Your Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(event) => onDisplayNameChange(event.target.value)}
                placeholder="Enter nickname"
                maxLength={24}
              />
            </label>
            <p className="waiting-lobby-copy">The game sets the entry fee. You’ll see the fee in the lobby before playing.</p>

            <button
              type="submit"
              className="private-room-primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creating..." : "Create And Enter"}
            </button>
          </form>
        ) : (
          <form
            className="private-room-form home-room-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmitJoin();
            }}
          >
            <label className="private-room-field">
              <span>Room Code</span>
              <input
                type="text"
                value={roomCode}
                onChange={(event) =>
                  onRoomCodeChange(event.target.value.toUpperCase())
                }
                placeholder="Paste code"
                maxLength={6}
              />
            </label>

            <label className="private-room-field">
              <span>Your Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(event) => onDisplayNameChange(event.target.value)}
                placeholder="Enter nickname"
                maxLength={24}
              />
            </label>

            <button
              type="submit"
              className="private-room-primary-button"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Joining..." : "Join Room"}
            </button>
          </form>
        )}
      </aside>
    </div>
  );
}

function PlayerAvatarIcon({ players }) {
  if (players === 2) {
    return (
      <svg
        className="player-mode-avatar-svg"
        viewBox="0 0 72 72"
        width="44"
        height="44"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pm2-blue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7ec4ff" />
            <stop offset="100%" stopColor="#2f7dff" />
          </linearGradient>
          <linearGradient id="pm2-red" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff8a8a" />
            <stop offset="100%" stopColor="#e83838" />
          </linearGradient>
        </defs>
        {/* back/left person */}
        <g>
          <circle cx="26" cy="24" r="11" fill="url(#pm2-blue)" stroke="#d5dae3" strokeWidth="2.2" />
          <path
            d="M10 58c1.8-14.5 8.2-21.5 16-21.5S40.2 43.5 42 58Z"
            fill="url(#pm2-blue)"
            stroke="#d5dae3"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
        {/* front/right person */}
        <g>
          <circle cx="46" cy="24" r="11" fill="url(#pm2-red)" stroke="#d5dae3" strokeWidth="2.2" />
          <path
            d="M30 58c1.8-14.5 8.2-21.5 16-21.5S60.2 43.5 62 58Z"
            fill="url(#pm2-red)"
            stroke="#d5dae3"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  return (
    <svg
      className="player-mode-avatar-svg"
      viewBox="0 0 72 72"
      width="44"
      height="44"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pm4-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7ec4ff" />
          <stop offset="100%" stopColor="#2f7dff" />
        </linearGradient>
        <linearGradient id="pm4-yellow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe27a" />
          <stop offset="100%" stopColor="#f0b423" />
        </linearGradient>
        <linearGradient id="pm4-green" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6aeba0" />
          <stop offset="100%" stopColor="#1ea34d" />
        </linearGradient>
        <linearGradient id="pm4-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff8a8a" />
          <stop offset="100%" stopColor="#e83838" />
        </linearGradient>
      </defs>
      {[
        { cx: 24, cy: 22, fill: "url(#pm4-blue)" },
        { cx: 48, cy: 22, fill: "url(#pm4-yellow)" },
        { cx: 24, cy: 48, fill: "url(#pm4-green)" },
        { cx: 48, cy: 48, fill: "url(#pm4-red)" },
      ].map((p) => (
        <g key={`${p.cx}-${p.cy}`}>
          <circle
            cx={p.cx}
            cy={p.cy - 7}
            r="7.2"
            fill={p.fill}
            stroke="#d5dae3"
            strokeWidth="1.8"
          />
          <path
            d={`M${p.cx - 10.5} ${p.cy + 12}c1.2-9.2 5.4-13.8 10.5-13.8s9.3 4.6 10.5 13.8Z`}
            fill={p.fill}
            stroke="#d5dae3"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      ))}
    </svg>
  );
}

function PlayerModeCard({ players, tone, onPlay }) {
  if (players === 2 || players === 4) {
    return (
      <button
        type="button"
        className="player-mode-image-button"
        onClick={onPlay}
        aria-label={`Play ${players === 2 ? "two" : "four"}-player game`}
      >
        <img
          src={
            players === 2
              ? "/assets/Two-Player%20Game%20Button-Photoroom.webp"
              : "/assets/four_player_game_mode-Photoroom%20(1).png"
          }
          alt=""
          width={656}
          height={1199}
          draggable={false}
        />
      </button>
    );
  }

  return (
    <article className={`player-mode-card player-mode-card-${tone}`}>
      <div className="player-mode-top">
        <div className="player-mode-icon" aria-hidden="true">
          <PlayerAvatarIcon players={players} />
        </div>
        <div className="player-mode-copy">
          <strong>{players} PLAYER</strong>
        </div>
      </div>
      <button type="button" className="player-mode-play" onClick={onPlay}>
        <span>PLAY NOW</span>
        <span className="player-mode-play-arrow" aria-hidden="true">
          ›
        </span>
      </button>
    </article>
  );
}

function MenuScreen({
  appState,
  onModeSelect,
  onOpenUtilities,
  onOpenHistory,
  onOpenWallet,
  overlay = null,
}) {
  return (
    <AppFrame
      screenClassName="screen-menu"
      backdrop={<GameBackdrop />}
      overlay={overlay}
    >
      <MenuHeader
        profile={appState.profile}
        wallet={appState.wallet}
        onOpenWallet={onOpenWallet}
        onUtilities={onOpenUtilities}
        onNotifications={onOpenHistory}
      />

      <section className="menu-home-layout menu-home-layout-modern">
        <div className="menu-home-hero menu-home-hero-modern">
          <img
            className="menu-ludo-hero menu-ludo-hero-modern"
            src="/assets/brand.webp"
            alt="Ludo logo"
            width={1536}
            height={1024}
            draggable={false}
          />
        </div>

        <div className="menu-home-cta-group">
          <div
            className="menu-home-player-options"
            role="group"
            aria-label="Choose players"
          >
            <PlayerModeCard
              players={2}
              tone="blue"
              onPlay={() => onModeSelect("online2")}
            />
            <PlayerModeCard
              players={4}
              tone="green"
              onPlay={() => onModeSelect("online4")}
            />
          </div>
          {IS_TOURNAMENT_MODE_VISIBLE ? (
            <Link className="menu-tournament-link" href="/tournaments">Tournament Mode →</Link>
          ) : null}
          {IS_FRIENDS_MODE_VISIBLE ? (
            <button type="button" className="private-room-primary-button menu-custom-room-button" onClick={() => onModeSelect("friends")}>
              Custom Room <span>Create or join with friends</span>
            </button>
          ) : null}
        </div>
      </section>
    </AppFrame>
  );
}

function ProviderOpeningScreen({ message = "Loading game..." }) {
  return (
    <AppFrame screenClassName="screen-menu screen-provider-opening">
      <section
        className="provider-opening-panel"
        aria-busy="true"
        aria-live="polite"
      >
        <img
          src="/assets/orengelogo.png"
          alt="Orenge"
          className="provider-opening-logo"
        />
        <div
          className="provider-opening-progress"
          role="progressbar"
          aria-label={message}
        >
          <span className="provider-opening-progress-fill" />
        </div>
        <p className="provider-opening-sr-only">{message}</p>
      </section>
    </AppFrame>
  );
}

function OperatorAccessBlockedScreen({ message }) {
  const closeUrl = getLaunchCloseUrl();
  return (
    <AppFrame
      screenClassName="screen-menu screen-access-blocked"
      backdrop={<GameBackdrop />}
    >
      <section className="access-blocked-panel" role="alert">
        <strong>{message}</strong>
        {closeUrl ? (
          <button
            type="button"
            className="level-card-join-button"
            style={{ marginTop: "1rem" }}
            onClick={() => exitGame(closeUrl)}
          >
            <span>Return to Lobby</span>
          </button>
        ) : null}
      </section>
    </AppFrame>
  );
}

function BoardHeader({
  profile,
  wallet,
  onUtilities,
  onOpenWallet,
  onNotifications,
}) {
  return (
    <MainHeader
      profile={profile}
      wallet={wallet}
      onOpenWallet={onOpenWallet}
      onNotifications={onNotifications}
      onUtilities={onUtilities}
    />
  );
}

function GameScreenHeader({ wallet, onMenu, onOpenWallet, onHelp }) {
  return (
    <header className="game-header-bar">
      <button
        type="button"
        className="game-header-icon-button is-svg-icon"
        onClick={onMenu}
        aria-label="Open menu"
      >
        <MenuIcon />
      </button>

      <button
        type="button"
        className="game-header-wallet"
        onClick={onOpenWallet}
        aria-label={`Open wallet. Balance ${formatCompactNumber(wallet.availableBalance)}`}
        disabled={!onOpenWallet}
      >
        <span className="game-header-wallet-icon" aria-hidden="true">
          <WalletIcon />
        </span>
        <span className="game-header-wallet-value">
          {formatCompactNumber(wallet.availableBalance)}
        </span>
      </button>

      <button
        type="button"
        className="game-header-icon-button is-svg-icon"
        onClick={onHelp}
        aria-label="Open history"
      >
        <HistoryIcon />
      </button>
    </header>
  );
}

function GameSideDrawer({
  isOpen,
  profile,
  wallet,
  isSoundOn,
  onClose,
  onToggleSound,
  onOpenHistory,
  onLeave,
}) {
  const [selectedAvatarId, setSelectedAvatarId] = useSelectedProfileAvatar();
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || isAvatarPickerOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAvatarPickerOpen, isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const displayName = profile?.displayName || "Guest Player";
  const activeAvatar = resolveUserAvatarOption(selectedAvatarId);

  return (
    <div
      className="game-menu-scrim"
      role="presentation"
      onClick={() => {
        setIsAvatarPickerOpen(false);
        onClose();
      }}
    >
      <aside
        className="game-menu-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Game menu"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="game-menu-topbar">
          <span>Game Menu</span>
          <button
            type="button"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onClose();
            }}
            aria-label="Close menu"
          >
            <CloseIcon />
          </button>
        </div>

        <button
          type="button"
          className="game-menu-profile is-interactive"
          onClick={() => setIsAvatarPickerOpen(true)}
          aria-label="Change profile icon"
        >
          <UserProfileAvatar
            avatarId={selectedAvatarId}
            displayName={displayName}
          />
          <div>
            <strong>{displayName}</strong>
            <span>{formatCompactNumber(wallet.availableBalance)}</span>
          </div>
        </button>

        <div className="game-menu-options">
          <button
            type="button"
            className="game-menu-option"
            onClick={() => setIsAvatarPickerOpen(true)}
          >
            <span>Profile Icon</span>
            <span className="game-menu-avatar-pill">{activeAvatar.label}</span>
          </button>
          <button
            type="button"
            className="game-menu-option"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onOpenHistory?.();
              onClose();
            }}
          >
            History
          </button>
          <button
            type="button"
            className="game-menu-option game-menu-toggle"
            onClick={onToggleSound}
            aria-pressed={isSoundOn}
          >
            <span>Sound</span>
            <span className={`game-sound-switch ${isSoundOn ? "is-on" : ""}`}>
              <span />
            </span>
          </button>
          {onLeave ? (
            <button
              type="button"
              className="game-menu-option game-menu-leave"
              onClick={() => {
                setIsAvatarPickerOpen(false);
                onClose();
                onLeave();
              }}
            >
              Leave Room
            </button>
          ) : null}
        </div>
      </aside>

      <ProfileAvatarPickerDialog
        isOpen={isAvatarPickerOpen}
        displayName={displayName}
        selectedAvatarId={selectedAvatarId}
        onSelectAvatar={setSelectedAvatarId}
        onClose={() => setIsAvatarPickerOpen(false)}
      />
    </div>
  );
}

function HomeSideDrawer({
  isOpen,
  profile,
  wallet,
  isSoundOn,
  onClose,
  onToggleSound,
  onOpenHistory,
  onStartMode,
}) {
  const [selectedAvatarId, setSelectedAvatarId] = useSelectedProfileAvatar();
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || isAvatarPickerOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAvatarPickerOpen, isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const displayName = profile?.displayName || "Guest Player";
  const activeAvatar = resolveUserAvatarOption(selectedAvatarId);

  return (
    <div
      className="game-menu-scrim home-menu-scrim"
      role="presentation"
      onClick={() => {
        setIsAvatarPickerOpen(false);
        onClose();
      }}
    >
      <aside
        className="game-menu-drawer home-menu-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Home settings"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="game-menu-topbar">
          <span>Settings</span>
          <button
            type="button"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onClose();
            }}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        <button
          type="button"
          className="game-menu-profile is-interactive"
          onClick={() => setIsAvatarPickerOpen(true)}
          aria-label="Change profile icon"
        >
          <UserProfileAvatar
            avatarId={selectedAvatarId}
            displayName={displayName}
          />
          <div>
            <strong>{displayName}</strong>
            <span>{formatCompactNumber(wallet.availableBalance)}</span>
          </div>
        </button>

        <div className="game-menu-options">
          <button
            type="button"
            className="game-menu-option"
            onClick={() => setIsAvatarPickerOpen(true)}
          >
            <span>Profile Icon</span>
            <span className="game-menu-avatar-pill">{activeAvatar.label}</span>
          </button>
          <button
            type="button"
            className="game-menu-option"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onOpenHistory?.();
              onClose();
            }}
          >
            History
          </button>
          <button
            type="button"
            className="game-menu-option game-menu-toggle"
            onClick={onToggleSound}
            aria-pressed={isSoundOn}
          >
            <span>Sound</span>
            <span className={`game-sound-switch ${isSoundOn ? "is-on" : ""}`}>
              <span />
            </span>
          </button>
          <button
            type="button"
            className="game-menu-option"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onStartMode?.("online2");
              onClose();
            }}
          >
            2 Player
          </button>
          <button
            type="button"
            className="game-menu-option"
            onClick={() => {
              setIsAvatarPickerOpen(false);
              onStartMode?.("online4");
              onClose();
            }}
          >
            4 Player
          </button>
          {getLaunchCloseUrl() ? (
            <button
              type="button"
              className="game-menu-option"
              onClick={() => {
                setIsAvatarPickerOpen(false);
                onClose();
                exitGame(getLaunchCloseUrl());
              }}
            >
              Exit Game
            </button>
          ) : null}
        </div>
      </aside>

      <ProfileAvatarPickerDialog
        isOpen={isAvatarPickerOpen}
        displayName={displayName}
        selectedAvatarId={selectedAvatarId}
        onSelectAvatar={setSelectedAvatarId}
        onClose={() => setIsAvatarPickerOpen(false)}
      />
    </div>
  );
}

function HistorySideDrawer({ isOpen, history = [], onClose }) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="game-menu-scrim home-menu-scrim"
      role="presentation"
      onClick={onClose}
    >
      <aside
        className="game-menu-drawer home-menu-drawer history-menu-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Match history"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="game-menu-topbar">
          <span>History</span>
          <button type="button" onClick={onClose} aria-label="Close history">
            <CloseIcon />
          </button>
        </div>

        <div className="history-drawer-list">
          {history.length ? (
            history.map((item) => {
              const roomLabel =
                item.roomLabel || formatRoomIdLabel(item.roomId || item.room);
              const roundId = item.roundId || item.roomId || item.room || roomLabel;
              const endNote =
                item.reason
                  ? null
                  : getMatchEndNoteForRoom(item.roomId || item.room) ||
                    (roomLabel ? getMatchEndNoteForRoom(roomLabel) : null);
              const title = endNote?.title || item.title || item.outcome;
              const outcome = endNote?.outcome || item.outcome;
              const reason = item.reason || endNote?.reason || null;

              return (
                <article key={item.id} className="history-drawer-card">
                  <div className="history-drawer-copy">
                    <strong>{title}</strong>
                    {reason ? (
                      <span className="history-drawer-reason">{reason}</span>
                    ) : null}
                    {roundId ? (
                      <span
                        className="history-drawer-room"
                        style={{ wordBreak: "break-all" }}
                      >
                        Bet ID: {roundId}
                      </span>
                    ) : null}
                    <span className="history-drawer-date">
                      {item.date || item.when}
                    </span>
                  </div>
                  <div className="history-drawer-result">
                    <span>{outcome}</span>
                    <strong
                      className={
                        item.delta >= 0 ? "delta-positive" : "delta-negative"
                      }
                    >
                      {item.delta >= 0 ? "+" : "-"}
                      {formatCurrency(Math.abs(item.amount ?? item.delta ?? 0))}
                    </strong>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="history-drawer-empty">
              No entry fees or winnings yet.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function beginDiceRollSound() {
  soundController.diceRollSpin();
}

function DieFace({ value, active, showRollCue = false }) {
  return (
    <div
      className={`die-face-shell ${active ? "is-active" : ""} ${showRollCue ? "has-roll-cue" : ""}`}
    >
      <Dice3D value={value} active={active} rollDurationMs={DICE_ROLL_MIN_SPIN_MS} />
      {showRollCue ? <RollCueArrow /> : null}
    </div>
  );
}

function RollCueArrow() {
  return (
    <img
      className="dice-roll-cue-arrow"
      src="/assets/roll-cue-arrow.svg"
      alt=""
      width={72}
      height={48}
      draggable={false}
      aria-hidden="true"
    />
  );
}

function RollDiceButton({ value, onRollDice, rolling = false, showRollCue = false }) {
  const pressHandlers = useImmediatePress(onRollDice, rolling);

  return (
    <button
      type="button"
      className={`die-face-shell die-roll-button is-active ${rolling ? "is-rolling" : ""} ${showRollCue ? "has-roll-cue" : ""}`}
      {...pressHandlers}
      disabled={rolling}
      aria-label="Roll dice"
    >
      {rolling ? (
        <Dice3D
          value={value}
          rolling
          active
          rollDurationMs={DICE_ROLL_MIN_SPIN_MS}
        />
      ) : (
        <Dice3D value={value} active rollDurationMs={DICE_ROLL_MIN_SPIN_MS} />
      )}
      {showRollCue && !rolling ? <RollCueArrow /> : null}
    </button>
  );
}

function PlayerStatusCard({
  player,
  avatar = USER_PROFILE_AVATAR_OPTIONS[0],
  color,
  isUser,
  isCurrentTurn,
  diceValue,
  lastDiceValue = 1,
  rollTargetValue = null,
  turnProgress,
  turnSecondsLeft = 0,
  canRollDice = false,
  isRollingDice = false,
  isWaitingToRoll = false,
  onRollDice,
}) {
  const finishedTokens = player.tokens.filter(
    (token) => token >= FINISHED_PROGRESS,
  ).length;
  const showRollCue = canRollDice || isRollingDice;
  const spinningValue = rollTargetValue ?? lastDiceValue;
  // Prefer rolling animation over the settled face so opponents/bots don't
  // skip the tumble when the server result arrives early.
  // While waiting for another human to roll, keep a static face (Ludo King style)
  // — animate only when isRollingDice / opponentDiceSpin kicks in after they roll.
  const diceSlot = isRollingDice ? (
    <RollDiceButton
      value={spinningValue}
      onRollDice={onRollDice}
      rolling
      showRollCue
    />
  ) : diceValue ? (
    <DieFace value={diceValue} active={isCurrentTurn} />
  ) : canRollDice ? (
    <RollDiceButton
      value={lastDiceValue}
      onRollDice={onRollDice}
      showRollCue
    />
  ) : isWaitingToRoll ? (
    <DieFace value={lastDiceValue} active={isCurrentTurn} />
  ) : (
    <div className="die-slot" aria-hidden="true" />
  );

  const showTurnTimer = isCurrentTurn && !player.isAbandoned;
  const isUrgent = showTurnTimer && isUser && turnSecondsLeft <= 5;
  const clampedProgress = showTurnTimer
    ? Math.max(0, Math.min(1, turnProgress))
    : 0;

  return (
    <article
      className={`board-player-card color-${color} ${isCurrentTurn ? "is-current-turn" : ""} ${isUser ? "is-user" : ""} ${player.isAbandoned ? "is-abandoned" : ""} ${showTurnTimer ? "has-turn-timer" : ""} ${isUrgent ? "is-turn-urgent" : ""}`}
      style={
        showTurnTimer
          ? { "--turn-progress": clampedProgress }
          : undefined
      }
      aria-label={
        showTurnTimer
          ? `${isUser ? "Your turn" : `${player.name}'s turn`}, ${Math.max(0, turnSecondsLeft)} seconds left`
          : undefined
      }
    >
      {player.isAbandoned ? (
        <div className="player-abandoned-overlay">
          <span>Abandoned</span>
        </div>
      ) : null}
      <div className="player-card-row">
        <span className="user-profile-custom-avatar player-card-avatar">
          <LobbyAvatarRound avatar={avatar} alt="" />
        </span>

        <div className="player-card-copy">
          <strong>{player.name}</strong>
          {isUser ? <span className="player-you-badge">You</span> : null}
        </div>

        <div className="player-turn-column">
          {diceSlot}

          <div
            className="player-token-dots"
            aria-label={`${finishedTokens} tokens home`}
          >
            {Array.from({ length: 4 }, (_, index) => (
              <span
                key={index}
                className={
                  index < finishedTokens ? "is-complete" : "is-pending"
                }
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

function BoardToken({
  color,
  stackIndex,
  stackCount = 1,
  isSelectable,
  showChoiceRing = false,
  isUserTurnToken = false,
  onSelect,
}) {
  const pressHandlers = useImmediatePress(onSelect, !isSelectable);
  const stackClass = `stack-count-${Math.min(Math.max(stackCount, 1), 8)} stack-i-${stackIndex}`;
  const tokenImage = (
    <TokenPin
      color={color}
      className={`board-token token-${color} ${isSelectable ? "is-selectable" : ""} ${isUserTurnToken ? "is-user-turn-token" : ""}`}
      width={100}
      height={125}
    />
  );
  const markerContent = (
    <>
      <span className="token-base-ring" aria-hidden="true" />
      {showChoiceRing ? (
        <span className="token-choice-ring" aria-hidden="true" />
      ) : null}
      {tokenImage}
    </>
  );

  if (!isSelectable) {
    return (
      <span
        className={`board-token-marker ${stackClass}${isUserTurnToken ? " is-user-turn-token" : ""}`}
      >
        {markerContent}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={`board-token-button ${stackClass} is-choice`}
      {...pressHandlers}
      aria-label={`Move ${color} token`}
    >
      {markerContent}
    </button>
  );
}

function HouseToken({ color, isSelectable, showChoiceRing = false, onSelect }) {
  const pressHandlers = useImmediatePress(onSelect, !isSelectable);
  const tokenImage = (
    <TokenPin
      color={color}
      className={`house-token token-${color} ${isSelectable ? "is-selectable" : ""}`}
      width={100}
      height={125}
    />
  );
  const markerContent = (
    <>
      <span className="token-base-ring" aria-hidden="true" />
      {showChoiceRing ? (
        <span className="token-choice-ring" aria-hidden="true" />
      ) : null}
      {tokenImage}
    </>
  );

  if (!isSelectable) {
    return <span className="house-token-marker">{markerContent}</span>;
  }

  return (
    <button
      type="button"
      className="house-token-button is-choice"
      {...pressHandlers}
      aria-label={`Move ${color} token`}
    >
      {markerContent}
    </button>
  );
}

function HouseYardSlot({
  color,
  slotIndex,
  token,
  isRollingPlayerChoosing,
  selectableTokenIndexes,
  userPlayerId,
  onSelectToken,
}) {
  const isSelectable =
    isRollingPlayerChoosing &&
    token?.playerId === userPlayerId &&
    isTokenSelectable(selectableTokenIndexes, token.tokenIndex);
  const showChoiceRing = isSelectable;
  const slotPressHandlers = useImmediatePress(
    isSelectable ? () => onSelectToken?.(token.tokenIndex) : undefined,
    !isSelectable,
  );

  return (
    <div
      className={`house-slot house-slot-${slotIndex}${isSelectable ? " is-token-choice-slot" : ""}`}
      {...(isSelectable
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `Move ${token.color} token`,
            ...slotPressHandlers,
            onKeyDown(event) {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectToken?.(token.tokenIndex);
              }
            },
          }
        : {})}
    >
      {token ? (
        <HouseToken
          color={token.color}
          isSelectable={isSelectable}
          showChoiceRing={showChoiceRing}
          onSelect={
            isSelectable ? () => onSelectToken?.(token.tokenIndex) : undefined
          }
        />
      ) : null}
    </div>
  );
}

function BoardPathCell({
  cellKey,
  className,
  tokens,
  isRollingPlayerChoosing,
  selectableTokenIndexes,
  shouldHighlightUserBoardTokens,
  userPlayerId,
  onSelectToken,
  isSafe,
  safeStarColor,
  zoneColor,
  arrowAsset,
}) {
  const selectableTokenOnCell = tokens.find(
    (token) =>
      isRollingPlayerChoosing &&
      token.playerId === userPlayerId &&
      isTokenSelectable(selectableTokenIndexes, token.tokenIndex),
  );
  const cellPressHandlers = useImmediatePress(
    selectableTokenOnCell
      ? () => onSelectToken?.(selectableTokenOnCell.tokenIndex)
      : undefined,
    !selectableTokenOnCell,
  );

  return (
    <div
      className={`${className}${selectableTokenOnCell ? " is-token-choice-cell" : ""}`}
      {...(selectableTokenOnCell
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `Move ${selectableTokenOnCell.color} token`,
            ...cellPressHandlers,
            onKeyDown(event) {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectToken?.(selectableTokenOnCell.tokenIndex);
              }
            },
          }
        : {})}
    >
      {isSafe && (
        <img
          className="safe-star"
          src={pickSafeStar(safeStarColor ?? zoneColor)}
          alt=""
          width={12}
          height={11}
          draggable={false}
        />
      )}
      {arrowAsset && (
        <img
          className={`board-arrow board-arrow-${cellKey}`}
          src={arrowAsset}
          alt=""
          width={15}
          height={15}
          draggable={false}
        />
      )}
      {tokens.map((token, tokenIndex) => {
        const isSelectable =
          isRollingPlayerChoosing &&
          token.playerId === userPlayerId &&
          isTokenSelectable(selectableTokenIndexes, token.tokenIndex);
        const showChoiceRing = isSelectable;
        const isUserTurnToken =
          shouldHighlightUserBoardTokens && token.playerId === userPlayerId;

        return (
          <BoardToken
            key={token.id}
            color={token.color}
            stackIndex={tokenIndex}
            stackCount={tokens.length}
            isSelectable={isSelectable}
            showChoiceRing={showChoiceRing}
            isUserTurnToken={isUserTurnToken}
            onSelect={
              isSelectable
                ? () => onSelectToken?.(token.tokenIndex)
                : undefined
            }
          />
        );
      })}
    </div>
  );
}

function LudoBoard({
  match,
  selectableTokenIndexes = [],
  onSelectToken,
  onAnimationChange,
  onTokenStep,
  onTokenCapture,
  onStarLand,
  userPlayerId,
}) {
  const [displayPlayers, setDisplayPlayers] = useState(() =>
    clonePlayersForBoard(match.players),
  );
  const displayPlayersRef = useRef(displayPlayers);
  const pendingPlayersRef = useRef(null);
  const animationTimeoutsRef = useRef([]);
  const captureAnimationTimeoutsRef = useRef([]);
  const animationCompletionTimeoutRef = useRef(null);
  const isAnimatingRef = useRef(false);
  const [capturedTokenAnimations, setCapturedTokenAnimations] = useState([]);
  const userColor = useMemo(
    () => match.players.find((player) => player.id === userPlayerId)?.color,
    [match.players, userPlayerId],
  );
  const activeTurnColor = useMemo(
    () =>
      match.players.find((player) => player.id === match.currentTurnUserId)
        ?.color ?? null,
    [match.players, match.currentTurnUserId],
  );
  const boardRotation = useMemo(
    () => getBoardRotationQuarterTurns(userColor) * 90,
    [userColor],
  );
  const boardSurfaceRef = useRef(null);

  useEffect(() => {
    const node = boardSurfaceRef.current;
    if (!node) {
      return undefined;
    }

    const syncBoardMetrics = () => {
      const width = node.getBoundingClientRect().width;
      if (!width) {
        return;
      }

      const tile = width / 15;
      node.style.setProperty("--size-board", `${width}px`);
      node.style.setProperty("--size-tile", `${tile}px`);
    };

    syncBoardMetrics();

    const observer = new ResizeObserver(syncBoardMetrics);
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    displayPlayersRef.current = displayPlayers;
  }, [displayPlayers]);

  function startCapturedTokenAnimations(animations, startDelayMs) {
    captureAnimationTimeoutsRef.current.forEach((timeoutId) =>
      window.clearTimeout(timeoutId),
    );
    captureAnimationTimeoutsRef.current = [];

    if (!animations.length) {
      setCapturedTokenAnimations([]);
      return;
    }

    const initialAnimations = animations.map((animation) => ({
      id: animation.id,
      color: animation.color,
      position: animation.positions[0],
    }));

    captureAnimationTimeoutsRef.current.push(
      window.setTimeout(() => {
        onTokenCapture?.();
        setCapturedTokenAnimations(initialAnimations);
      }, startDelayMs),
    );

    animations.forEach((animation) => {
      animation.positions.slice(1).forEach((position, positionIndex) => {
        captureAnimationTimeoutsRef.current.push(
          window.setTimeout(() => {
            setCapturedTokenAnimations((currentAnimations) =>
              currentAnimations.map((currentAnimation) =>
                currentAnimation.id === animation.id
                  ? { ...currentAnimation, position }
                  : currentAnimation,
              ),
            );
          }, startDelayMs + CAPTURE_RETURN_STEP_MS * (positionIndex + 1)),
        );
      });
    });

    const maxPositions = Math.max(
      ...animations.map((animation) => animation.positions.length),
    );

    captureAnimationTimeoutsRef.current.push(
      window.setTimeout(() => {
        setCapturedTokenAnimations([]);
        captureAnimationTimeoutsRef.current = [];
      }, startDelayMs + CAPTURE_RETURN_STEP_MS * maxPositions),
    );
  }

  useEffect(() => {
    return () => {
      animationTimeoutsRef.current.forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      animationTimeoutsRef.current = [];
      captureAnimationTimeoutsRef.current.forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      captureAnimationTimeoutsRef.current = [];
      if (animationCompletionTimeoutRef.current) {
        window.clearTimeout(animationCompletionTimeoutRef.current);
        animationCompletionTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const nextPlayers = clonePlayersForBoard(match.players);
    const currentPlayers = displayPlayersRef.current;

    if (
      currentPlayers.length !== nextPlayers.length ||
      currentPlayers.some(
        (player, index) => player.id !== nextPlayers[index]?.id,
      )
    ) {
      animationTimeoutsRef.current.forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      animationTimeoutsRef.current = [];
      captureAnimationTimeoutsRef.current.forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      captureAnimationTimeoutsRef.current = [];
      if (animationCompletionTimeoutRef.current) {
        window.clearTimeout(animationCompletionTimeoutRef.current);
        animationCompletionTimeoutRef.current = null;
      }
      pendingPlayersRef.current = null;
      isAnimatingRef.current = false;
      onAnimationChange?.(false);
      window.queueMicrotask(() => {
        setCapturedTokenAnimations([]);
        setDisplayPlayers(nextPlayers);
      });
      return;
    }

    if (sameBoardTokenState(currentPlayers, nextPlayers)) {
      if (!isAnimatingRef.current) {
        setDisplayPlayers(nextPlayers);
      }
      return;
    }

    if (isAnimatingRef.current) {
      pendingPlayersRef.current = nextPlayers;
      return;
    }

    const frames = buildTokenAnimationFrames(currentPlayers, nextPlayers);
    const landsOnStar = moveLandsOnStarCell(currentPlayers, nextPlayers);
    const capturedAnimations = buildCapturedTokenAnimations(
      currentPlayers,
      nextPlayers,
    );
    const captureMaxPositions = capturedAnimations.length
      ? Math.max(
          ...capturedAnimations.map((animation) => animation.positions.length),
        )
      : 0;
    const moveAnimationDuration =
      frames.length > 1 ? TOKEN_STEP_ANIMATION_MS * (frames.length - 1) : 0;
    const captureAnimationDuration = capturedAnimations.length
      ? moveAnimationDuration + CAPTURE_RETURN_STEP_MS * captureMaxPositions
      : 0;
    const totalAnimationDuration = Math.max(
      moveAnimationDuration,
      captureAnimationDuration,
    );

    if (totalAnimationDuration <= 0) {
      onTokenStep?.();
      if (landsOnStar) {
        onStarLand?.();
      }
      setDisplayPlayers(nextPlayers);
      startCapturedTokenAnimations(capturedAnimations, 0);
      return;
    }

    onAnimationChange?.(true);
    isAnimatingRef.current = true;
    animationTimeoutsRef.current =
      frames.length > 1
        ? frames.map((framePlayers, frameIndex) =>
            window.setTimeout(
              () => {
                onTokenStep?.();
                setDisplayPlayers(framePlayers);
                if (landsOnStar && frameIndex === frames.length - 1) {
                  onStarLand?.();
                }
              },
              TOKEN_STEP_ANIMATION_MS * frameIndex,
            ),
          )
        : [];
    startCapturedTokenAnimations(
      capturedAnimations,
      moveAnimationDuration,
    );
    if (animationCompletionTimeoutRef.current) {
      window.clearTimeout(animationCompletionTimeoutRef.current);
    }
    animationCompletionTimeoutRef.current = window.setTimeout(() => {
      isAnimatingRef.current = false;
      animationTimeoutsRef.current = [];
      animationCompletionTimeoutRef.current = null;
      onAnimationChange?.(false);
      const pendingPlayers = pendingPlayersRef.current;
      pendingPlayersRef.current = null;

      if (
        pendingPlayers &&
        !sameBoardTokenState(displayPlayersRef.current, pendingPlayers)
      ) {
        setDisplayPlayers(pendingPlayers);
      }
    }, totalAnimationDuration);
  }, [match.players, onAnimationChange, onTokenCapture, onTokenStep, onStarLand]);

  const animatingCapturedTokenIds = useMemo(
    () => new Set(capturedTokenAnimations.map((animation) => animation.id)),
    [capturedTokenAnimations],
  );

  const { tokenMap, yardTokenMap, finishTokens } = useMemo(() => {
    const boardEntries = new Map();
    const yardEntries = {
      red: Array(4).fill(null),
      green: Array(4).fill(null),
      yellow: Array(4).fill(null),
      blue: Array(4).fill(null),
    };
    const finished = [];

    displayPlayers.forEach((player) => {
      player.tokens.forEach((progress, tokenIndex) => {
        const token = {
          id: `${player.id}-${tokenIndex}`,
          color: player.color,
          playerId: player.id,
          tokenIndex,
        };

        if (animatingCapturedTokenIds.has(token.id)) {
          return;
        }

        if (progress === -1) {
          yardEntries[player.color][tokenIndex] = token;
          return;
        }

        if (progress >= FINISHED_PROGRESS) {
          finished.push(token);
          return;
        }

        const [row, col] = resolveTokenCell(player.color, progress, tokenIndex);
        const key = `${row}-${col}`;
        const tokens = boardEntries.get(key) ?? [];
        tokens.push(token);
        boardEntries.set(key, tokens);
      });
    });

    return {
      tokenMap: boardEntries,
      yardTokenMap: yardEntries,
      finishTokens: finished,
    };
  }, [displayPlayers, animatingCapturedTokenIds]);
  const shouldHighlightUserBoardTokens =
    match.currentTurnUserId === userPlayerId &&
    (match.phase === "rolling" || match.phase === "awaiting-move");
  const isRollingPlayerChoosing =
    match.phase === "awaiting-move" &&
    match.currentTurnUserId === userPlayerId;

  return (
    <div className="ludo-board-frame">
      <div
        ref={boardSurfaceRef}
        className="ludo-board-surface"
        style={{
          transform: `rotate(${boardRotation}deg)`,
          "--token-upright-rotation": `${-boardRotation}deg`,
        }}
      >
        {Object.keys(HOME_ASSETS).map((color) => (
          <div
            key={`${color}-yard`}
            className={`board-house-overlay house-${color}${activeTurnColor === color ? " is-turn-house" : ""}`}
          >
            {Array.from({ length: 4 }, (_, slotIndex) => (
              <HouseYardSlot
                key={`${color}-${slotIndex}`}
                color={color}
                slotIndex={slotIndex}
                token={yardTokenMap[color][slotIndex]}
                isRollingPlayerChoosing={isRollingPlayerChoosing}
                selectableTokenIndexes={selectableTokenIndexes}
                userPlayerId={userPlayerId}
                onSelectToken={onSelectToken}
              />
            ))}
          </div>
        ))}

        <div className="board-grid">
          {Array.from({ length: 15 * 15 }, (_, index) => {
            const row = Math.floor(index / 15);
            const col = index % 15;
            const key = `${row}-${col}`;
            const tokens = tokenMap.get(key) ?? [];
            const pathIndex = BOARD_PATH_INDEX.get(key);
            const zoneColor = getZoneColor(row, col);
            const homeLaneColor = HOME_LANE_LOOKUP.get(key);
            const yardColor = YARD_LOOKUP.get(key);
            const arrowAsset = BOARD_ARROWS[key];
            const startCellColor = START_CELLS[key];
            const safeStarColor = STAR_SAFE_CELLS[key];
            const isPath = pathIndex !== undefined;
            const isSafe = Boolean(safeStarColor);
            const isFinalHomeZone =
              row >= 6 && row <= 8 && col >= 6 && col <= 8;

            const classNames = ["board-cell"];

            if (isPath) classNames.push("is-path");
            if (homeLaneColor) classNames.push(`lane-${homeLaneColor}`);
            if (startCellColor) classNames.push(`start-${startCellColor}`);
            if (yardColor) classNames.push(`yard-${yardColor}`);
            if (isFinalHomeZone) classNames.push("is-final-home-zone");
            if (row === 7 && col === 7) classNames.push("is-center-cell");
            if (isSafe) classNames.push("is-safe");

            return (
              <BoardPathCell
                key={key}
                cellKey={key}
                className={classNames.join(" ")}
                tokens={tokens}
                isRollingPlayerChoosing={isRollingPlayerChoosing}
                selectableTokenIndexes={selectableTokenIndexes}
                shouldHighlightUserBoardTokens={shouldHighlightUserBoardTokens}
                userPlayerId={userPlayerId}
                onSelectToken={onSelectToken}
                isSafe={isSafe}
                safeStarColor={safeStarColor}
                zoneColor={zoneColor}
                arrowAsset={arrowAsset}
              />
            );
          })}
        </div>

        {(() => {
          const finishCountByColor = finishTokens.reduce((counts, token) => {
            counts[token.color] = (counts[token.color] || 0) + 1;
            return counts;
          }, {});
          const finishSlotByColor = {
            red: 0,
            green: 0,
            yellow: 0,
            blue: 0,
          };

          return finishTokens.map((token) => {
            const finishCount = finishCountByColor[token.color] || 1;
            const finishSlot = finishSlotByColor[token.color] || 0;
            finishSlotByColor[token.color] = finishSlot + 1;
            const position = getHomeFinishCenterPercent(
              token.color,
              finishSlot,
              finishCount,
            );

            return (
              <span
                key={`finish-${token.id}`}
                className="board-finish-token-slot"
                style={{
                  left: `${position.left}%`,
                  top: `${position.top}%`,
                }}
              >
                <BoardToken
                  color={token.color}
                  stackIndex={0}
                  stackCount={1}
                  isSelectable={false}
                  showChoiceRing={false}
                  isUserTurnToken={false}
                />
              </span>
            );
          });
        })()}

        {capturedTokenAnimations.map((animation) => (
          <span
            key={animation.id}
            className="captured-token-marker"
            style={{
              left: `${animation.position.left}%`,
              top: `${animation.position.top}%`,
            }}
          >
            <span className="token-base-ring" aria-hidden="true" />
            <TokenPin
              color={animation.color}
              className={`captured-token-overlay token-${animation.color}`}
              width={100}
              height={125}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

function BoardScreen({
  appState,
  match,
  turnProgress,
  userPlayerId,
  statusMessage = "",
  rollingDiceUserId = null,
  onSelectToken,
  onRollDice,
  onLeave,
  onOpenUtilities,
  onOpenWallet,
  onOpenHistory,
  onPotIntroComplete,
}) {
  const { topPlayers, bottomPlayers } = useMemo(
    () => resolvePlayerCardRows(match.players, userPlayerId),
    [match.players, userPlayerId],
  );
  const [selectedAvatarId] = useSelectedProfileAvatar();
  const playerAvatarById = useMemo(() => {
    const avatarsByPlayerId = new Map();
    const userAvatar = resolveUserAvatarOption(selectedAvatarId);
    const fallbackSeed = match.roomId || match.id || "ludo-match";
    let opponentIndex = 0;

    for (const seatPlayer of match.players) {
      if (seatPlayer.id === userPlayerId) {
        avatarsByPlayerId.set(seatPlayer.id, userAvatar);
        continue;
      }

      const seed = seatPlayer.id || seatPlayer.name || fallbackSeed;
      avatarsByPlayerId.set(
        seatPlayer.id,
        resolveOpponentAvatarOption(seed, opponentIndex),
      );
      opponentIndex += 1;
    }

    return avatarsByPlayerId;
  }, [match.id, match.players, match.roomId, selectedAvatarId, userPlayerId]);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSoundOn, setIsSoundOn] = useSoundSetting();
  const [missTurnWarningCount, setMissTurnWarningCount] = useState(0);
  const warnedMissStateRef = useRef({ matchId: null, count: 0 });
  const [autoSpinExpiredTurnId, setAutoSpinExpiredTurnId] = useState(null);
  const [opponentDiceSpin, setOpponentDiceSpin] = useState(null);
  const [boardSyncMatch, setBoardSyncMatch] = useState(match);
  const [isBoardAnimating, setIsBoardAnimating] = useState(false);
  const [isPassingDice, setIsPassingDice] = useState(false);
  const [heldTurnUserId, setHeldTurnUserId] = useState(match.currentTurnUserId);
  const [heldDiceValue, setHeldDiceValue] = useState(match.dice ?? null);
  const settledTurnUserIdRef = useRef(match.currentTurnUserId);
  const settledDiceValueRef = useRef(match.dice ?? null);
  const passDiceTimeoutRef = useRef(null);
  const previousTurnUserIdRef = useRef(match.currentTurnUserId);
  const previousPhaseRef = useRef(match.phase);
  const currentTurnUserIdRef = useRef(match.currentTurnUserId);
  const previousOpponentDiceRef = useRef({
    turnUserId: match.currentTurnUserId,
    dice: match.dice ?? null,
  });
  const opponentSpinTimeoutRef = useRef(null);
  const queuedBoardMatchRef = useRef(match);
  const opponentSpinStartedAtRef = useRef(0);
  const opponentRollSoundKeyRef = useRef(null);
  const [lastDiceByPlayer, setLastDiceByPlayer] = useState(() => new Map());
  const matchPotAmount = match.pot ?? 0;
  const [potIntroPhase, setPotIntroPhase] = useState("visible");
  const potIntroMatchIdRef = useRef(match.id);
  const isPotIntroBlocking = potIntroPhase !== "done";
  const turnTimeoutSeconds =
    match.turnTimeoutSeconds ?? match.turnTimer ?? 30;
  const turnSecondsLeft = isPotIntroBlocking
    ? turnTimeoutSeconds
    : Math.max(0, Math.ceil(turnProgress * turnTimeoutSeconds));

  useEffect(() => {
    if (potIntroMatchIdRef.current === match.id) {
      return;
    }

    potIntroMatchIdRef.current = match.id;
    setPotIntroPhase("visible");
  }, [match.id]);

  useEffect(() => {
    if (!userPlayerId || match.phase === "finished" || match.winnerId) {
      return undefined;
    }

    const userPlayer = match.players.find((player) => player.id === userPlayerId);
    const missedTurns = Number(userPlayer?.missedTurns ?? 0);

    if (missedTurns === 0) {
      warnedMissStateRef.current = { matchId: match.id, count: 0 };
      const resetId = window.setTimeout(() => setMissTurnWarningCount(0), 0);
      return () => window.clearTimeout(resetId);
    }

    const previous = warnedMissStateRef.current;
    if (
      missedTurns >= 1 &&
      !userPlayer?.isAbandoned &&
      (previous.matchId !== match.id || missedTurns > previous.count)
    ) {
      warnedMissStateRef.current = { matchId: match.id, count: missedTurns };
      const timerId = window.setTimeout(
        () => setMissTurnWarningCount(missedTurns),
        0,
      );
      return () => window.clearTimeout(timerId);
    }

    return undefined;
  }, [match.id, match.phase, match.players, match.winnerId, userPlayerId]);

  useEffect(() => {
    if (potIntroPhase !== "visible") {
      return undefined;
    }

    soundController.matchStart();

    const hideTimeoutId = window.setTimeout(() => {
      setPotIntroPhase("exiting");
    }, 3000);

    return () => window.clearTimeout(hideTimeoutId);
  }, [potIntroPhase, match.id]);

  useEffect(() => {
    if (potIntroPhase !== "exiting") {
      return undefined;
    }

    const doneTimeoutId = window.setTimeout(() => {
      setPotIntroPhase("done");
    }, 600);

    return () => window.clearTimeout(doneTimeoutId);
  }, [potIntroPhase]);

  useEffect(() => {
    if (potIntroPhase !== "done") {
      return;
    }

    onPotIntroComplete?.();
  }, [potIntroPhase, onPotIntroComplete]);

  useEffect(() => {
    setLastDiceByPlayer(new Map());
  }, [match.id]);

  useEffect(() => {
    setLastDiceByPlayer((currentDiceByPlayer) => {
      const nextDiceByPlayer = new Map(currentDiceByPlayer);

      if (match.dice && match.currentTurnUserId) {
        nextDiceByPlayer.set(match.currentTurnUserId, match.dice);
      }
      if (match.lastRollDice && match.lastRollUserId) {
        nextDiceByPlayer.set(match.lastRollUserId, match.lastRollDice);
      }

      return nextDiceByPlayer;
    });
  }, [
    match.currentTurnUserId,
    match.dice,
    match.lastRollDice,
    match.lastRollUserId,
  ]);

  useEffect(() => {
    currentTurnUserIdRef.current = match.currentTurnUserId;
  }, [match.currentTurnUserId]);

  useEffect(() => {
    return () => {
      if (passDiceTimeoutRef.current) {
        window.clearTimeout(passDiceTimeoutRef.current);
      }
    };
  }, []);

  function clearPassDiceTimeout() {
    if (passDiceTimeoutRef.current) {
      window.clearTimeout(passDiceTimeoutRef.current);
      passDiceTimeoutRef.current = null;
    }
  }

  function syncHeldTurnToMatch() {
    clearPassDiceTimeout();
    setIsPassingDice(false);
    setHeldTurnUserId(currentTurnUserIdRef.current);
    setHeldDiceValue(match.dice ?? null);
    settledTurnUserIdRef.current = currentTurnUserIdRef.current;
    settledDiceValueRef.current = match.dice ?? null;
  }

  function releaseDicePassHold() {
    clearPassDiceTimeout();
    setIsPassingDice(false);
    setHeldTurnUserId(currentTurnUserIdRef.current);
    setHeldDiceValue(null);
    settledTurnUserIdRef.current = currentTurnUserIdRef.current;
    settledDiceValueRef.current = null;
  }

  function shouldDelayDicePass(previousTurnUserId, previousPhase) {
    return (
      previousTurnUserId &&
      previousTurnUserId !== match.currentTurnUserId &&
      match.phase === "rolling" &&
      !match.dice &&
      previousPhase !== "advancing"
    );
  }

  function beginDicePassHold(previousTurnUserId) {
    clearPassDiceTimeout();
    setHeldTurnUserId(previousTurnUserId);
    setHeldDiceValue(
      settledDiceValueRef.current ??
        lastDiceByPlayer.get(previousTurnUserId) ??
        match.lastRollDice ??
        null,
    );
    setIsPassingDice(true);
    passDiceTimeoutRef.current = window.setTimeout(() => {
      passDiceTimeoutRef.current = null;
      releaseDicePassHold();
    }, DICE_PASS_DELAY_MS);
  }

  useEffect(() => {
    if (isBoardAnimating || isPassingDice) {
      previousTurnUserIdRef.current = match.currentTurnUserId;
      previousPhaseRef.current = match.phase;
      return;
    }

    const previousTurnUserId = previousTurnUserIdRef.current;
    const previousPhase = previousPhaseRef.current;

    if (shouldDelayDicePass(previousTurnUserId, previousPhase)) {
      beginDicePassHold(previousTurnUserId);
    } else {
      setHeldTurnUserId(match.currentTurnUserId);
      setHeldDiceValue(match.dice ?? null);
      settledTurnUserIdRef.current = match.currentTurnUserId;
      settledDiceValueRef.current = match.dice ?? null;
    }

    previousTurnUserIdRef.current = match.currentTurnUserId;
    previousPhaseRef.current = match.phase;
  }, [
    isBoardAnimating,
    isPassingDice,
    match.currentTurnUserId,
    match.dice,
    match.lastRollDice,
    match.phase,
  ]);

  function handleBoardAnimationChange(isAnimating) {
    if (isAnimating) {
      setHeldTurnUserId(settledTurnUserIdRef.current ?? match.currentTurnUserId);
      setHeldDiceValue(settledDiceValueRef.current);
      setIsBoardAnimating(true);
      return;
    }

    setIsBoardAnimating(false);
    const heldUserId = settledTurnUserIdRef.current ?? heldTurnUserId;

    if (
      heldUserId &&
      heldUserId !== match.currentTurnUserId &&
      match.phase === "rolling" &&
      !match.dice
    ) {
      beginDicePassHold(heldUserId);
      return;
    }

    syncHeldTurnToMatch();
  }

  function getLastDiceValue(playerId) {
    return lastDiceByPlayer.get(playerId) ?? match.dice ?? 1;
  }

  function getRollTargetValue(playerId) {
    if (opponentDiceSpin?.userId === playerId) {
      return opponentDiceSpin.value;
    }

    if (rollingDiceUserId === playerId && match.dice) {
      return match.dice;
    }

    return null;
  }

  function getVisibleDiceValue(playerId) {
    if (opponentDiceSpin?.userId === playerId) {
      return opponentDiceSpin.revealing ? opponentDiceSpin.value : null;
    }

    if (rollingDiceUserId === playerId) {
      return null;
    }

    if (
      (isBoardAnimating || isPassingDice) &&
      heldTurnUserId === playerId &&
      heldDiceValue
    ) {
      return heldDiceValue;
    }

    if (
      isPassingDice &&
      heldTurnUserId === playerId &&
      lastDiceByPlayer.get(playerId)
    ) {
      return lastDiceByPlayer.get(playerId);
    }

    const isCurrentTurnPlayer = match.currentTurnUserId === playerId;

    if (isCurrentTurnPlayer && match.dice) {
      return match.dice;
    }

    // Current player has not rolled yet this turn — leave dice slot to roll UI.
    if (isCurrentTurnPlayer) {
      return null;
    }

    return (
      lastDiceByPlayer.get(playerId) ??
      (match.lastRollUserId === playerId ? match.lastRollDice : null) ??
      null
    );
  }

  const isHoldingTurnDisplay =
    isBoardAnimating || isPassingDice || Boolean(opponentDiceSpin);
  const canRollDice =
    !isPotIntroBlocking &&
    !isHoldingTurnDisplay &&
    match.phase === "rolling" &&
    match.currentTurnUserId === userPlayerId &&
    !match.dice &&
    Boolean(onRollDice);
  const visibleTurnUserId = isHoldingTurnDisplay
    ? heldTurnUserId ?? opponentDiceSpin?.userId ?? match.currentTurnUserId
    : match.currentTurnUserId;
  const nextTurnPlayer = match.players.find(
    (player) => player.id === match.currentTurnUserId,
  );
  // Bot/opponent dice only start after the previous play + pass wait finishes.
  const autoRollingDiceUserId =
    !isPotIntroBlocking &&
    !isBoardAnimating &&
    !isPassingDice &&
    !opponentDiceSpin &&
    match.phase === "rolling" &&
    !match.dice &&
    nextTurnPlayer?.isBot
      ? match.currentTurnUserId
      : null;
  const waitingToRollUserId =
    !isPotIntroBlocking &&
    !isBoardAnimating &&
    !isPassingDice &&
    !opponentDiceSpin &&
    match.phase === "rolling" &&
    !match.dice &&
    match.currentTurnUserId !== userPlayerId &&
    !nextTurnPlayer?.isBot
      ? match.currentTurnUserId
      : null;

  useEffect(() => {
    setBoardSyncMatch(match);
    queuedBoardMatchRef.current = match;
    setOpponentDiceSpin(null);
    opponentSpinStartedAtRef.current = 0;
    opponentRollSoundKeyRef.current = null;
    if (opponentSpinTimeoutRef.current) {
      window.clearTimeout(opponentSpinTimeoutRef.current);
      opponentSpinTimeoutRef.current = null;
    }
    previousOpponentDiceRef.current = {
      turnUserId: match.currentTurnUserId,
      dice: match.dice ?? null,
    };
  }, [match.id]);

  useEffect(() => {
    queuedBoardMatchRef.current = match;

    if (isPotIntroBlocking) {
      if (!opponentDiceSpin) {
        setBoardSyncMatch(match);
      }
      return undefined;
    }

    // Wait until the previous player/opponent finish animating and the half-second
    // dice pass delay completes before starting the next opponent dice.
    if (isBoardAnimating || isPassingDice) {
      return undefined;
    }

    const previousDice = previousOpponentDiceRef.current;
    const turnUserId = match.currentTurnUserId;
    const dice = match.dice ?? null;
    const diceJustAppeared =
      dice != null &&
      turnUserId &&
      turnUserId !== userPlayerId &&
      (previousDice.dice == null ||
        previousDice.turnUserId !== turnUserId ||
        previousDice.dice !== dice);

    if (diceJustAppeared) {
      // Already handling this exact roll — don't restart timers/sound.
      if (
        opponentDiceSpin?.userId === turnUserId &&
        opponentDiceSpin.value === dice &&
        !opponentDiceSpin.revealing
      ) {
        previousOpponentDiceRef.current = { turnUserId, dice };
        return undefined;
      }

      previousOpponentDiceRef.current = {
        turnUserId,
        dice,
      };

      if (opponentSpinTimeoutRef.current) {
        window.clearTimeout(opponentSpinTimeoutRef.current);
      }

      const spinAlreadyStarted = opponentSpinStartedAtRef.current > 0;
      if (!spinAlreadyStarted) {
        opponentSpinStartedAtRef.current = Date.now();
      }

      const soundKey = `${turnUserId}:${dice}`;
      if (opponentRollSoundKeyRef.current !== soundKey) {
        // Only play if auto-roll hasn't already started the sound for this turn.
        const autoSoundKey = `auto:${turnUserId}`;
        if (opponentRollSoundKeyRef.current !== autoSoundKey) {
          beginDiceRollSound();
        }
        opponentRollSoundKeyRef.current = soundKey;
      }

      const elapsedMs = Date.now() - opponentSpinStartedAtRef.current;
      const remainingSpinMs = spinAlreadyStarted
        ? Math.max(180, DICE_ROLL_MIN_SPIN_MS - elapsedMs)
        : DICE_ROLL_MIN_SPIN_MS;

      // Keep the current board snapshot (pre-move). Do NOT apply match.players yet.
      setHeldTurnUserId(turnUserId);
      setHeldDiceValue(dice);
      settledTurnUserIdRef.current = turnUserId;
      settledDiceValueRef.current = dice;
      setLastDiceByPlayer((currentDiceByPlayer) => {
        const nextDiceByPlayer = new Map(currentDiceByPlayer);
        nextDiceByPlayer.set(turnUserId, dice);
        return nextDiceByPlayer;
      });
      setOpponentDiceSpin({
        userId: turnUserId,
        value: dice,
        revealing: false,
      });
      setAutoSpinExpiredTurnId(null);

      opponentSpinTimeoutRef.current = window.setTimeout(() => {
        // 1) Show the final dice face first
        setOpponentDiceSpin((current) =>
          current?.userId === turnUserId
            ? { ...current, revealing: true }
            : current,
        );

        // 2) Then release the queued goti move after the face is visible
        opponentSpinTimeoutRef.current = window.setTimeout(() => {
          setBoardSyncMatch(queuedBoardMatchRef.current);
          opponentSpinTimeoutRef.current = window.setTimeout(() => {
            opponentSpinTimeoutRef.current = null;
            opponentSpinStartedAtRef.current = 0;
            opponentRollSoundKeyRef.current = null;
            setOpponentDiceSpin((current) =>
              current?.userId === turnUserId ? null : current,
            );
          }, 160);
        }, 220);
      }, remainingSpinMs);

      return undefined;
    }

    previousOpponentDiceRef.current = {
      turnUserId,
      dice,
    };

    // While opponent/bot dice is spinning or revealing, hold the board.
    if (opponentDiceSpin) {
      return undefined;
    }

    setBoardSyncMatch(match);
    return undefined;
  }, [
    isPotIntroBlocking,
    isBoardAnimating,
    isPassingDice,
    match,
    opponentDiceSpin,
    userPlayerId,
  ]);

  useEffect(() => {
    return () => {
      if (opponentSpinTimeoutRef.current) {
        window.clearTimeout(opponentSpinTimeoutRef.current);
        opponentSpinTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!autoRollingDiceUserId) {
      setAutoSpinExpiredTurnId(null);
      return undefined;
    }

    setAutoSpinExpiredTurnId(null);

    if (!opponentSpinStartedAtRef.current) {
      opponentSpinStartedAtRef.current = Date.now();
    }

    const autoSoundKey = `auto:${autoRollingDiceUserId}`;
    if (opponentRollSoundKeyRef.current !== autoSoundKey) {
      opponentRollSoundKeyRef.current = autoSoundKey;
      beginDiceRollSound();
    }

    return undefined;
  }, [autoRollingDiceUserId]);

  const isRollingPlayerChoosing =
    !isPotIntroBlocking &&
    !isHoldingTurnDisplay &&
    match.phase === "awaiting-move" &&
    match.currentTurnUserId === userPlayerId;

  return (
    <AppFrame
      screenClassName="screen-board screen-board-match"
      backdrop={<GameBackdrop />}
      overlay={
        <>
          <GameSideDrawer
            isOpen={isGameMenuOpen}
            profile={appState.profile}
            wallet={appState.wallet}
            isSoundOn={isSoundOn}
            onClose={() => setIsGameMenuOpen(false)}
            onToggleSound={() => setIsSoundOn((current) => !current)}
            onOpenHistory={() => setIsHistoryOpen(true)}
            onLeave={onLeave}
          />
          <HistorySideDrawer
            isOpen={isHistoryOpen}
            history={appState.history}
            onClose={() => setIsHistoryOpen(false)}
          />
        </>
      }
    >
      <GameScreenHeader
        wallet={appState.wallet}
        onMenu={() => setIsGameMenuOpen(true)}
        onOpenWallet={undefined}
        onHelp={() => setIsHistoryOpen(true)}
      />

      <MissTurnWarningToast
        isOpen={
          missTurnWarningCount > 0 &&
          match.phase !== "finished" &&
          !match.winnerId
        }
        missedTurns={missTurnWarningCount}
        maxMissedTurns={MAX_MISSED_TURNS}
        onClose={() => setMissTurnWarningCount(0)}
      />

      {statusMessage ? (
        <div className="board-status-banner">{statusMessage}</div>
      ) : null}

      <MatchPotIntroOverlay
        potAmount={matchPotAmount}
        phase={potIntroPhase}
      />

      <section className="board-screen-mobile">
        <div className="board-player-row board-player-row-top">
          {topPlayers.map((player, index) =>
            player ? (
              <PlayerStatusCard
                key={player.id}
                player={player}
                avatar={
                  playerAvatarById.get(player.id) ??
                  USER_PROFILE_AVATAR_OPTIONS[0]
                }
                color={player.color}
                isUser={player.id === userPlayerId}
                isCurrentTurn={visibleTurnUserId === player.id}
                diceValue={getVisibleDiceValue(player.id)}
                lastDiceValue={getLastDiceValue(player.id)}
                rollTargetValue={getRollTargetValue(player.id)}
                canRollDice={canRollDice && visibleTurnUserId === player.id}
                isRollingDice={
                  rollingDiceUserId === player.id ||
                  (opponentDiceSpin?.userId === player.id &&
                    !opponentDiceSpin.revealing) ||
                  (autoRollingDiceUserId === player.id &&
                    autoSpinExpiredTurnId !== player.id)
                }
                isWaitingToRoll={
                  waitingToRollUserId === player.id ||
                  autoSpinExpiredTurnId === player.id
                }
                onRollDice={onRollDice}
                turnProgress={
                  isPotIntroBlocking
                    ? 0
                    : visibleTurnUserId === player.id
                      ? turnProgress
                      : 0
                }
                turnSecondsLeft={
                  isPotIntroBlocking
                    ? 0
                    : visibleTurnUserId === player.id
                      ? turnSecondsLeft
                      : 0
                }
              />
            ) : (
              <div
                key={`top-empty-${index}`}
                className="board-player-card-spacer"
                aria-hidden="true"
              />
            ),
          )}
        </div>

        <div className="board-stage-shell">
          <div className="board-stage-rail" aria-hidden="true" />
          <LudoBoard
            match={boardSyncMatch}
            selectableTokenIndexes={
              isRollingPlayerChoosing ? match.selectableTokenIndexes : []
            }
            onSelectToken={
              isRollingPlayerChoosing ? onSelectToken : undefined
            }
            onAnimationChange={handleBoardAnimationChange}
            onTokenStep={() => soundController.tokenStep()}
            onTokenCapture={() => soundController.tokenCapture()}
            onStarLand={() => soundController.starLand()}
            userPlayerId={userPlayerId}
          />
        </div>

        <div className="board-player-row board-player-row-bottom">
          {bottomPlayers.map((player, index) =>
            player ? (
              <PlayerStatusCard
                key={player.id}
                player={player}
                avatar={
                  playerAvatarById.get(player.id) ??
                  USER_PROFILE_AVATAR_OPTIONS[0]
                }
                color={player.color}
                isUser={player.id === userPlayerId}
                isCurrentTurn={visibleTurnUserId === player.id}
                diceValue={getVisibleDiceValue(player.id)}
                lastDiceValue={getLastDiceValue(player.id)}
                rollTargetValue={getRollTargetValue(player.id)}
                canRollDice={canRollDice && visibleTurnUserId === player.id}
                isRollingDice={
                  rollingDiceUserId === player.id ||
                  (opponentDiceSpin?.userId === player.id &&
                    !opponentDiceSpin.revealing) ||
                  (autoRollingDiceUserId === player.id &&
                    autoSpinExpiredTurnId !== player.id)
                }
                isWaitingToRoll={
                  waitingToRollUserId === player.id ||
                  autoSpinExpiredTurnId === player.id
                }
                onRollDice={onRollDice}
                turnProgress={
                  isPotIntroBlocking
                    ? 0
                    : visibleTurnUserId === player.id
                      ? turnProgress
                      : 0
                }
                turnSecondsLeft={
                  isPotIntroBlocking
                    ? 0
                    : visibleTurnUserId === player.id
                      ? turnSecondsLeft
                      : 0
                }
              />
            ) : (
              <div
                key={`bottom-empty-${index}`}
                className="board-player-card-spacer"
                aria-hidden="true"
              />
            ),
          )}
        </div>
      </section>
    </AppFrame>
  );
}

function LobbyOpponentSlotCard({
  slotIndex,
  opponentCount,
  roomSeed,
  entryFee = 0,
  assignedSeat = null,
  isMatched,
  isFailed,
}) {
  const avatarSeed =
    assignedSeat?.userId || assignedSeat?.displayName || roomSeed;
  const orderedAvatars = useMemo(
    () => rotateLobbyAvatars(avatarSeed, slotIndex),
    [avatarSeed, slotIndex],
  );
  const matchedAvatar = selectMatchedLobbyAvatar(orderedAvatars);
  const reelDelay = `${-(slotIndex * 0.42).toFixed(2)}s`;
  const seatLabel =
    opponentCount === 1 ? "Opponent" : `Opponent ${slotIndex + 1}`;
  const assignedName =
    typeof assignedSeat?.displayName === "string"
      ? assignedSeat.displayName.trim()
      : "";
  const resolvedName = isFailed
    ? "Unavailable"
    : assignedName || (isMatched ? "Player Ready" : "Searching...");

  return (
    <article
      className={`lobby-faceoff-slot ${opponentCount > 1 ? "is-compact" : ""} ${isMatched ? "is-matched" : ""} ${isFailed ? "is-failed" : ""}`}
      aria-label={`${seatLabel}: ${resolvedName}`}
    >
      <div
        className={`lobby-slot-drum ${isMatched ? "is-matched" : ""} ${isFailed ? "is-failed" : ""}`}
        style={{ "--slot-loop-count": orderedAvatars.length }}
      >
        {isMatched || isFailed ? (
          <div className="lobby-slot-locked-stage">
            <LobbyAvatarRound avatar={matchedAvatar} />
          </div>
        ) : (
          <div className="lobby-slot-viewport" aria-hidden="true">
            <div
              className="lobby-slot-track"
              style={{ animationDelay: reelDelay }}
            >
              {[...orderedAvatars, ...orderedAvatars].map(
                (avatar, itemIndex) => (
                  <div
                    key={`${avatar.id}-${itemIndex}`}
                    className="lobby-slot-item"
                  >
                    <LobbyAvatarRound avatar={avatar} />
                  </div>
                ),
              )}
            </div>
          </div>
        )}
      </div>

      <strong className="lobby-faceoff-name">{resolvedName}</strong>

      <div className="lobby-stake-pill">
        <CoinChipIcon className="lobby-stake-coin" />
        <span>
          {isFailed
            ? "—"
            : isMatched
              ? formatCompactNumber(entryFee)
              : "..."}
        </span>
      </div>
    </article>
  );
}

function WaitingLobbyScreen({
  appState,
  room,
  countdownMs,
  userPlayerId = null,
  isConnecting = false,
  isTransitionLocked = false,
  statusMessage = "",
  onLeave,
  onOpenWallet,
  onOpenHistory,
}) {
  const isStarting = isOnlineLobbyStarting(room);
  const isFailed = String(room?.status || "").toUpperCase() === "FINISHED";
  const hasTimedOut = countdownMs <= 0 || isStarting || isFailed;
  const maxPlayers = Math.max(2, Number(room?.maxPlayers) || 2);
  const realPlayerCount = Math.max(1, Number(room?.realPlayerCount) || 1);
  const opponentCount = maxPlayers - 1;
  const isFourPlayer = maxPlayers > 2;
  const roomSeats = Array.isArray(room?.seats) ? room.seats : [];
  const profileDisplayName = appState.profile?.displayName || "Guest Player";
  const mySeat = roomSeats.find((seat) =>
    userPlayerId ? seat.userId === userPlayerId : !seat.isBot,
  );
  const userDisplayName = mySeat?.displayName || profileDisplayName;
  const opponentSeats = roomSeats.filter((seat) => {
    if (mySeat?.userId) {
      return seat.userId !== mySeat.userId;
    }
    if (userPlayerId) {
      return seat.userId !== userPlayerId;
    }
    return seat.isBot || seat.displayName !== userDisplayName;
  });
  const entryFee = Number(room?.entryFee ?? 0);
  const prizePool = Number(room?.prizePool) || entryFee * maxPlayers;
  const roomSeed = room?.roomId || room?.roomCode || "online-room";
  const shortRoomId = formatRoomIdLabel(room.roomId) || room.roomCode;
  const [selectedAvatarId, setSelectedAvatarId] = useSelectedProfileAvatar();
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);

  const stageTitle = room?.levelName || `${maxPlayers} Player Arena`;
  const stageSubtitle = shortRoomId
    ? `${maxPlayers}P • Room ${shortRoomId}`
    : `${maxPlayers} Player`;

  return (
    <AppFrame
      screenClassName="screen-board screen-board-match screen-online-waiting"
      backdrop={null}
    >
      <BoardHeader
        profile={appState.profile}
        wallet={appState.wallet}
        onOpenWallet={onOpenWallet}
        onNotifications={onOpenHistory}
      />

      {statusMessage ? (
        <div className="board-status-banner">{statusMessage}</div>
      ) : null}

      <div className="lobby-stage-canvas">
        <header className="lobby-stage-crest">
          <img
            className="lobby-crest-logo"
            src="/assets/brand.webp"
            alt=""
            width={1536}
            height={1024}
            draggable={false}
          />
          <div className="lobby-crest-shield">
            <strong className="lobby-crest-title">{stageTitle}</strong>
            <span className="lobby-crest-sub">{stageSubtitle}</span>
          </div>
        </header>

        {isFourPlayer ? (
          <div className="lobby-faceoff-stage is-4p">
            <div className="lobby-faceoff-slot is-self is-compact">
              <button
                type="button"
                className="lobby-self-avatar-button"
                onClick={() => setIsAvatarPickerOpen(true)}
                disabled={isTransitionLocked}
                aria-label={`Change profile icon for ${userDisplayName}`}
              >
                <div className="lobby-self-frame is-compact">
                  <UserProfileAvatar
                    avatarId={selectedAvatarId}
                    displayName={userDisplayName}
                    className="lobby-self-avatar"
                  />
                </div>
              </button>

              <strong className="lobby-faceoff-name">{userDisplayName}</strong>

              <div className="lobby-stake-pill">
                <CoinChipIcon className="lobby-stake-coin" />
                <span>{formatCompactNumber(entryFee)}</span>
              </div>
            </div>

            <div className="lobby-vs-wordmark is-compact" aria-hidden="true">
              VS
            </div>

            <div className="lobby-opponents-row">
              {Array.from({ length: opponentCount }, (_, slotIndex) => {
                const assignedSeat = opponentSeats[slotIndex] ?? null;
                const isMatched =
                  Boolean(assignedSeat) ||
                  slotIndex + 1 < realPlayerCount ||
                  isStarting;

                return (
                  <LobbyOpponentSlotCard
                    key={slotIndex}
                    slotIndex={slotIndex}
                    opponentCount={opponentCount}
                    roomSeed={roomSeed}
                    entryFee={entryFee}
                    assignedSeat={assignedSeat}
                    isMatched={isMatched}
                    isFailed={isFailed}
                  />
                );
              })}
            </div>
          </div>
        ) : (
          <div className="lobby-faceoff-stage is-2p">
            <div className="lobby-faceoff-slot is-self">
              <button
                type="button"
                className="lobby-self-avatar-button"
                onClick={() => setIsAvatarPickerOpen(true)}
                disabled={isTransitionLocked}
                aria-label={`Change profile icon for ${userDisplayName}`}
              >
                <div className="lobby-self-frame">
                  <UserProfileAvatar
                    avatarId={selectedAvatarId}
                    displayName={userDisplayName}
                    className="lobby-self-avatar"
                  />
                </div>
              </button>

              <strong className="lobby-faceoff-name">{userDisplayName}</strong>

              <div className="lobby-stake-pill">
                <CoinChipIcon className="lobby-stake-coin" />
                <span>{formatCompactNumber(entryFee)}</span>
              </div>
            </div>

            <div className="lobby-vs-column" aria-hidden="true">
              <span className="lobby-vs-wordmark">VS</span>
            </div>

            <LobbyOpponentSlotCard
              slotIndex={0}
              opponentCount={1}
              roomSeed={roomSeed}
              entryFee={entryFee}
              assignedSeat={opponentSeats[0] ?? null}
              isMatched={
                Boolean(opponentSeats[0]) || realPlayerCount > 1 || isStarting
              }
              isFailed={isFailed}
            />
          </div>
        )}

        <div className="lobby-pot-box" role="status" aria-live="polite">
          {isFailed ? (
            <strong className="lobby-pot-value">Match Ended</strong>
          ) : isConnecting ? (
            <strong className="lobby-pot-value">--:--</strong>
          ) : isStarting ? (
            <div className="lobby-pot-row">
              <CoinChipIcon className="lobby-pot-coin" />
              <strong className="lobby-pot-value">
                {formatCurrency(prizePool)}
              </strong>
            </div>
          ) : (
            <strong className="lobby-pot-value">
              {hasTimedOut ? "00:00" : formatCountdown(countdownMs)}
            </strong>
          )}
          <span className="lobby-pot-meta">
            {isFailed
              ? "Could not start table"
              : isConnecting
                ? "Connecting to lobby..."
                : isStarting
                  ? "Starting match..."
                  : hasTimedOut
                    ? "Preparing players..."
                    : `Prize Pool ${formatCurrency(prizePool)}`}
          </span>
        </div>

        <button
          type="button"
          className="waiting-leave-button"
          onClick={onLeave}
          disabled={isTransitionLocked}
        >
          {isTransitionLocked ? "Entering Table..." : "Leave Lobby"}
        </button>

        <footer className="lobby-stage-footer">
          <p>
            Tip: If you miss {MAX_MISSED_TURNS} turns in the match, you will be
            removed and your opponent will win.
          </p>
          <span className="lobby-stage-brand">Pot Ludo</span>
        </footer>
      </div>

      <ProfileAvatarPickerDialog
        isOpen={!isTransitionLocked && isAvatarPickerOpen}
        displayName={userDisplayName}
        selectedAvatarId={selectedAvatarId}
        onSelectAvatar={setSelectedAvatarId}
        onClose={() => setIsAvatarPickerOpen(false)}
      />
    </AppFrame>
  );
}

function BoardTransitionScreen({
  appState,
  title = "Connecting",
  statusMessage = "",
}) {
  const resolvedStatus = statusMessage || "Preparing your table...";

  return (
    <AppFrame
      screenClassName="screen-board screen-board-match screen-board-transition"
      backdrop={<GameBackdrop />}
    >
      <BoardHeader
        profile={appState.profile}
        wallet={appState.wallet}
      />

      <section
        className="board-transition-panel"
        role="status"
        aria-live="polite"
      >
        <img
          className="board-transition-brand"
          src="/assets/brand.webp"
          alt=""
          width={1536}
          height={1024}
          draggable={false}
        />
        <span className="panel-label">Match Status</span>
        <strong>{title}</strong>
        <p className="panel-secondary">{resolvedStatus}</p>
        <progress
          className="board-transition-progress"
          aria-label={title}
        />
      </section>
    </AppFrame>
  );
}

function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Yes",
  cancelLabel = "No",
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog-scrim confirm-dialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={onCancel}
    >
      <aside
        className="dialog-card"
        onClick={(event) => event.stopPropagation()}
      >
        <strong>{title}</strong>
        <p>{message}</p>
        <div className="dialog-actions">
          <button
            type="button"
            className="dialog-button dialog-button-secondary"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="dialog-button dialog-button-primary"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </aside>
    </dialog>
  );
}

function MissTurnWarningToast({
  isOpen,
  missedTurns = 1,
  maxMissedTurns = MAX_MISSED_TURNS,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      onClose();
    }, 4500);

    return () => window.clearTimeout(timeoutId);
  }, [isOpen, missedTurns, onClose]);

  if (!isOpen) {
    return null;
  }

  const remainingMisses = Math.max(1, maxMissedTurns - missedTurns);
  const warningBody =
    remainingMisses === 1
      ? "Miss one more turn and you will be removed from the match."
      : `Miss ${remainingMisses} more turns and you will be removed from the match.`;

  return (
    <div className="miss-turn-warning-toast" role="status" aria-live="polite">
      <strong>{`Turn missed (${missedTurns}/${maxMissedTurns})`}</strong>
      <p>{warningBody}</p>
      <button
        type="button"
        className="miss-turn-warning-toast-close"
        aria-label="Dismiss warning"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}

function parseMissedTurnsFromEvents(events = []) {
  for (const event of events) {
    const detail = event?.detail || "";
    const match = detail.match(
      /^(.+?) was removed after missing (\d+) turns\.?$/i,
    );
    if (match) {
      return {
        playerName: match[1].trim(),
        missedTurns: Number(match[2]),
      };
    }
  }
  return null;
}

function computeMatchResultSummary(match, winnerId, userPlayerId, userDisplayName) {
  const winner = match.players.find((player) => player.id === winnerId);
  const missedLeave = parseMissedTurnsFromEvents(match.events);
  const winnerReason = match.winnerReason || null;
  const isMissedTurnsForfeit =
    winnerReason === "FORFEIT_MISSED_TURNS" || Boolean(missedLeave);
  const isVoluntaryForfeit =
    !isMissedTurnsForfeit &&
    (winnerReason === "FORFEIT" ||
      (match.events || []).some((event) =>
        /opponent left the 2-player match|won because the opponent left/i.test(
          event.detail || "",
        ),
      ));

  const didWin = Boolean(userPlayerId && winnerId === userPlayerId);
  const removedName = missedLeave?.playerName || null;
  const namesMatch = Boolean(
    removedName &&
      userDisplayName &&
      removedName.toLowerCase() === String(userDisplayName).toLowerCase(),
  );
  const abandonedHumans = match.players.filter(
    (player) => player.isAbandoned && !player.isBot,
  );
  const lostByMissedTurns = Boolean(
    isMissedTurnsForfeit &&
      !didWin &&
      (namesMatch ||
        (match.players.length === 2 && abandonedHumans.length >= 1)),
  );

  return {
    winner,
    winnerName: winner?.name || match.winnerDisplayName || "Winner",
    winnerColor: winner?.color || "blue",
    potAmount: match.pot ?? 0,
    isForfeitWin: isVoluntaryForfeit,
    isMissedTurnsForfeit,
    lostByMissedTurns,
    missedTurns: missedLeave?.missedTurns ?? MAX_MISSED_TURNS,
    removedPlayerName: removedName,
  };
}

function MatchPotIntroOverlay({ potAmount, phase }) {
  if (phase !== "visible" && phase !== "exiting") {
    return null;
  }

  return (
    <div
      className={`match-pot-intro-scrim ${phase === "exiting" ? "is-exiting" : "is-visible"}`}
      aria-live="polite"
    >
      <div className="match-pot-intro-card">
        <CoinChipIcon className="match-pot-intro-coin" />
        <span>Pot Amount</span>
        <strong>{formatCurrency(potAmount)}</strong>
      </div>
    </div>
  );
}

function MatchResultDialog({
  match,
  userPlayerId,
  userDisplayName,
  onGoHome,
  onStartNewGame,
  newGameLabel = "Play Again",
  lobbyNotice = "",
}) {
  const isFinished = Boolean(
    match && match.phase === "finished" && match.winnerId,
  );
  const didWin = isFinished && match.winnerId === userPlayerId;
  const summary = isFinished
    ? computeMatchResultSummary(
        match,
        match.winnerId,
        userPlayerId,
        userDisplayName,
      )
    : null;

  useEffect(() => {
    if (!isFinished || !summary?.lostByMissedTurns) {
      return;
    }

    const turns = summary.missedTurns || MAX_MISSED_TURNS;
    rememberMatchEndNote({
      roomId: match.roomId,
      roomCode: match.roomTitle,
      title: "Lost",
      outcome: "Lost",
      reason: `Missed ${turns} turns — auto leave`,
    });
  }, [
    isFinished,
    match?.roomId,
    match?.roomTitle,
    summary?.lostByMissedTurns,
    summary?.missedTurns,
  ]);

  const [showOverlay, setShowOverlay] = useState(false);

  useEffect(() => {
    if (!isFinished) {
      setShowOverlay(false);
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setShowOverlay(true);
    }, 1800);

    return () => window.clearTimeout(timerId);
  }, [isFinished, match?.id]);

  if (!isFinished || !showOverlay || !summary) {
    return null;
  }

  let subtitle;
  if (didWin) {
    if (summary.isMissedTurnsForfeit) {
      subtitle = `Opponent missed ${summary.missedTurns} turns — you are the winner!`;
    } else if (summary.isForfeitWin) {
      subtitle = "Opponent left — you are the winner!";
    } else {
      subtitle = "You claimed the pot.";
    }
  } else if (summary.lostByMissedTurns) {
    subtitle = `You lost — removed after missing ${summary.missedTurns} turns`;
  } else {
    subtitle = `${summary.winnerName} won the match`;
  }

  return (
    <div
      className={`dialog-scrim match-result-scrim ${didWin ? "is-win" : "is-loss"}`}
      role="presentation"
    >
      <aside
        className={`match-result-panel ${didWin ? "is-win" : "is-loss"}`}
        role="dialog"
        aria-modal="true"
        aria-label={
          didWin
            ? "You won the match"
            : summary.lostByMissedTurns
              ? "You lost after missing turns"
              : "Match finished"
        }
      >
        {didWin ? (
          <div className="match-result-confetti" aria-hidden="true">
            {Array.from({ length: 18 }, (_, index) => (
              <span
                key={index}
                className={`match-result-confetti-bit bit-${index % 6}`}
              />
            ))}
          </div>
        ) : null}

        <div className="match-result-hero">
          {didWin ? (
            <div className="match-result-crown" aria-hidden="true">
              ♛
            </div>
          ) : null}
          <div className="match-result-ribbon">
            <strong>
              {didWin
                ? "YOU WON!"
                : summary.lostByMissedTurns
                  ? "YOU LOST"
                  : "GAME OVER"}
            </strong>
          </div>
          <p className="match-result-congrats">
            {didWin
              ? "Congratulations!"
              : summary.lostByMissedTurns
                ? "Auto-removed from match"
                : "Better luck next time"}
          </p>
          <p className="match-result-subtitle">{subtitle}</p>
        </div>

        <div className="match-result-winner-card">
          <div className="match-result-goti-wrap">
            <TokenPin
              color={summary.winnerColor}
              className={`match-result-goti token-${summary.winnerColor}`}
              width={100}
              height={125}
            />
            <span className="match-result-winner-badge">Winner</span>
          </div>
          <div className="match-result-winner-copy">
            <span className="match-result-player-label">Winner</span>
            <strong className="match-result-player-name">
              {summary.winnerName}
            </strong>
            <div className="match-result-pot-chip">
              <CoinChipIcon className="match-result-pot-coin" />
              <span>Pot {formatCurrency(summary.potAmount)}</span>
            </div>
          </div>
        </div>

        {lobbyNotice ? <p className="match-result-lobby-notice" role="status">{lobbyNotice}</p> : null}
        <div className="match-result-actions">
          <button
            type="button"
            className="match-result-button match-result-button-primary"
            onClick={onStartNewGame}
          >
            {newGameLabel}
          </button>
          <button
            type="button"
            className="match-result-button match-result-button-secondary"
            onClick={onGoHome}
          >
            Home
          </button>
        </div>
      </aside>
    </div>
  );
}

function PrivateRoomSetupScreen({
  appState,
  activeTab,
  roomName,
  displayName,
  maxPlayers,
  onMaxPlayersChange,
  roomCode,
  statusMessage = "",
  onBack,
  onChangeTab,
  onRoomNameChange,
  onDisplayNameChange,
  onRoomCodeChange,
  onSubmitCreate,
  onSubmitJoin,
  onOpenUtilities,
  onOpenWallet,
  onOpenHistory,
}) {
  const isCreate = activeTab === "create";

  return (
    <AppFrame
      screenClassName="screen-board screen-private-lobby"
      backdrop={<GameBackdrop />}
    >
      <BoardHeader
        profile={appState.profile}
        wallet={appState.wallet}
        onUtilities={onOpenUtilities}
        onOpenWallet={onOpenWallet}
        onNotifications={onOpenHistory}
      />

      <section className="private-room-stage">
        <button
          type="button"
          className="private-room-back-button"
          onClick={onBack}
          aria-label="Go back"
        >
          <span aria-hidden="true">‹</span>
        </button>

        <div className="private-room-heading">
          <span className="panel-label">Play With Friends</span>
          <h1>Private Table</h1>
          <p>
            Create a room for your group or join with a code and sit down with
            your own people.
          </p>
        </div>

        {statusMessage ? (
          <div className="board-status-banner private-room-status-banner">
            {statusMessage}
          </div>
        ) : null}

        <section className="private-room-card">
          <div className="private-room-toggle">
            <button
              type="button"
              className={isCreate ? "is-active" : ""}
              onClick={() => onChangeTab("create")}
            >
              Create Room
            </button>
            <button
              type="button"
              className={!isCreate ? "is-active" : ""}
              onClick={() => onChangeTab("join")}
            >
              Join Room
            </button>
          </div>

          {isCreate ? (
            <form
              className="private-room-form"
              onSubmit={(event) => {
                event.preventDefault();
                onSubmitCreate();
              }}
            >
              <RoomPlayerCountPicker value={maxPlayers} onChange={onMaxPlayersChange} />
              <label className="private-room-field">
                <span>Room Name</span>
                <input
                  type="text"
                  value={roomName}
                  onChange={(event) => onRoomNameChange(event.target.value)}
                  placeholder="Weekend Table"
                  maxLength={32}
                />
              </label>

              <label className="private-room-field">
                <span>Your Name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(event) => onDisplayNameChange(event.target.value)}
                  placeholder="Enter nickname"
                  maxLength={24}
                />
              </label>

            <p className="waiting-lobby-copy">The game sets the entry fee. You’ll see the fee in the lobby before playing.</p>

              <button type="submit" className="private-room-primary-button">
                Create And Enter
              </button>
            </form>
          ) : (
            <form
              className="private-room-form"
              onSubmit={(event) => {
                event.preventDefault();
                onSubmitJoin();
              }}
            >
              <label className="private-room-field">
                <span>Room Code</span>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(event) =>
                    onRoomCodeChange(event.target.value.toUpperCase())
                  }
                  placeholder="Paste code"
                  maxLength={6}
                />
              </label>

              <label className="private-room-field">
                <span>Your Name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(event) => onDisplayNameChange(event.target.value)}
                  placeholder="Enter nickname"
                  maxLength={24}
                />
              </label>
              <button type="submit" className="private-room-primary-button">
                Join Room
              </button>
            </form>
          )}
        </section>
      </section>
    </AppFrame>
  );
}

function PrivateRoomLobbyScreen({
  appState,
  room,
  session,
  statusMessage = "",
  copiedCode = false,
  isStarting = false,
  onBack,
  onCopyCode,
  onStart,
  onTransferHost,
  onLeave,
  onOpenWallet,
  onOpenHistory,
}) {
  const isHost = session?.userId === room.hostUserId;

  return (
    <AppFrame
      screenClassName="screen-board screen-private-lobby"
      backdrop={<GameBackdrop />}
    >
      <BoardHeader
        profile={appState.profile}
        wallet={appState.wallet}
        onOpenWallet={onOpenWallet}
        onNotifications={onOpenHistory}
      />

      {statusMessage ? (
        <div className="board-status-banner">{statusMessage}</div>
      ) : null}

      <section className="board-room-strip">
        <div>
          <span className="board-room-label">Room</span>
          <strong>{room.roomName}</strong>
        </div>
        <div>
          <span className="board-room-label">Entry Fee</span>
          <strong>{formatCurrency(room.entryFee ?? 0)}</strong>
        </div>
        <div>
          <span className="board-room-label">Players</span>
          <strong>
            {room.occupiedSeats}/{room.maxPlayers}
          </strong>
        </div>
      </section>

      <section className="private-room-lobby-panel utility-panel">
        <div className="private-room-lobby-toprow">
          <button
            type="button"
            className="private-room-back-button"
            onClick={onBack}
            aria-label="Go back"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <span className="waiting-lobby-badge">
            {isHost
              ? "You are host"
              : `${room.hostDisplayName ?? "Host"} is host`}
          </span>
        </div>

        <div className="private-room-code-card">
          <span className="waiting-timer-label">Room Code</span>
          <strong>{room.roomCode}</strong>
          <button
            type="button"
            className="private-room-copy-button"
            onClick={onCopyCode}
          >
            {copiedCode ? "Copied" : "Copy Code"}
          </button>
        </div>

        <p className="waiting-lobby-copy">
          Share this code with your friends. The host can start when all {room.maxPlayers} players
          have joined. After each round, everyone returns here for the next game.
        </p>

        <aside className="lobby-miss-warning" role="note" aria-label="Turn warning">
          <strong>Important</strong>
          <p>
            If you miss {MAX_MISSED_TURNS} turns in the match, you will be
            removed and your opponent will win. Stay active and play on time.
          </p>
        </aside>

        <div className="private-room-member-list">
          {room.members.map((member) => {
            const canTransfer = isHost && member.userId !== session?.userId;

            return (
              <article key={member.userId} className="private-room-member-card">
                <div>
                  <strong>{member.displayName}</strong>
                  <span>{member.isHost ? "Host" : `Seat ${member.color}`}</span>
                </div>

                {canTransfer ? (
                  <button
                    type="button"
                    className="private-room-host-button"
                    onClick={() => onTransferHost(member.userId)}
                  >
                    Make Host
                  </button>
                ) : (
                  <span className="private-room-member-badge">
                    {member.userId === session?.userId ? "You" : member.color}
                  </span>
                )}
              </article>
            );
          })}
        </div>

        {isHost ? (
          <button
            type="button"
            className="private-room-primary-button"
            onClick={onStart}
            disabled={room.members.length !== room.maxPlayers || isStarting}
          >
            {isStarting ? "Starting…" : "Start Game"}
          </button>
        ) : null}

        <button
          type="button"
          className="waiting-leave-button"
          onClick={onLeave}
        >
          Leave Room
        </button>
      </section>
    </AppFrame>
  );
}

const PANEL_ROUTES = {
  menu: "/",
};

function withOperatorLaunchParams(href) {
  if (
    !isOperatorPlatformEnabled() ||
    typeof window === "undefined" ||
    !window.location.search
  ) {
    return href;
  }

  const currentParams = new URLSearchParams(window.location.search);
  const launchId = currentParams.get("id")?.trim();
  const gameId = currentParams.get("game_id") ?? currentParams.get("gameId");

  if (!launchId) {
    return href;
  }

  const [pathname, hash = ""] = href.split("#");
  const [path, query = ""] = pathname.split("?");
  const nextParams = new URLSearchParams(query);
  nextParams.set("id", launchId);
  nextParams.set("game_id", gameId?.trim() || "2");

  return `${path}?${nextParams.toString()}${hash ? `#${hash}` : ""}`;
}

function navigateToHref(router, href, { replace = false } = {}) {
  const nextHref = withOperatorLaunchParams(href);

  if (typeof window !== "undefined") {
    if (replace) {
      window.location.replace(nextHref);
    } else {
      window.location.assign(nextHref);
    }
    return;
  }

  if (replace) {
    router.replace(nextHref);
  } else {
    router.push(nextHref);
  }
}

function navigateToMenu(router) {
  // Always replace so browser Back does not re-enter /play/* and auto-start a match.
  // Prefer a hard navigation so leave/lobby exits never leave the player stuck on /play/*.
  const homeHref = withOperatorLaunchParams(PANEL_ROUTES.menu);
  if (typeof window !== "undefined") {
    window.location.replace(homeHref);
    return;
  }
  router?.replace?.(homeHref);
}

function resolveLudoExitUrl() {
  if (typeof window === "undefined") {
    return null;
  }

  const closeUrl =
    getLaunchCloseUrl() ||
    new URLSearchParams(window.location.search).get("close_url")?.trim() ||
    null;
  if (closeUrl) {
    return closeUrl;
  }

  try {
    const referrer = document.referrer?.trim();
    if (!referrer) {
      return null;
    }

    const referrerUrl = new URL(referrer);
    if (referrerUrl.origin === window.location.origin) {
      return null;
    }

    return referrer;
  } catch {
    return null;
  }
}

function useMenuBrowserBackExit() {
  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const pushGuardState = () => {
      window.history.pushState(
        {
          ...(window.history.state ?? {}),
          ludoMenuGuard: true,
          stamp: Date.now(),
        },
        "",
        window.location.href,
      );
    };

    const handlePopState = () => {
      const exitUrl = resolveLudoExitUrl();
      if (exitUrl) {
        exitGame(exitUrl);
        return;
      }

      // No external platform close_url/referrer: stay on the home page instead
      // of falling back into a leftover /levels or /play/online history entry.
      pushGuardState();
    };

    pushGuardState();
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);
}

function navigateToPanel(router, panel, onAfterNavigate) {
  const href = PANEL_ROUTES[panel] ?? PANEL_ROUTES.menu;

  onAfterNavigate?.();
  if (href === PANEL_ROUTES.menu) {
    navigateToMenu(router);
    return;
  }
  navigateToHref(router, href);
}

function navigateToMode(router, mode, onAfterNavigate) {
  const href = PLAY_ROUTES[mode];

  if (!href) {
    return;
  }

  onAfterNavigate?.();
  navigateToHref(router, href);
}

function useOperatorGatewayConsoleLogs(sessionToken) {
  useEffect(() => {
    return subscribeOperatorGatewayLogs(sessionToken, (event) => {
      console.info(`[Ludo operator gateway] ${event.action ?? event.eventType}`, {
        type: event.eventType,
        gameUserId: event.gameUserId,
        userId: event.userId,
        operatorId: event.operatorId,
        txnId: event.txnId,
        txnRefId: event.txnRefId,
        amount: event.amount,
        description: event.description,
        target: event.target,
        ip: event.ip,
        gameId: event.gameId,
        exchange: event.exchange,
        routingKey: event.routingKey,
        createdAt: event.createdAt,
      });
    });
  }, [sessionToken]);
}

export function MenuPageShell({ appState = mockBootState }) {
  const router = useRouter();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isFriendsRoomOpen, setIsFriendsRoomOpen] = useState(false);
  const [friendsActiveTab, setFriendsActiveTab] = useState("create");
  const [friendsRoomName, setFriendsRoomName] = useState("Weekend Table");
  const [friendsDisplayName, setFriendsDisplayName] = useState(
    appState.profile.displayName,
  );
  const [friendsMaxPlayers, setFriendsMaxPlayers] = useState(4);
  const [friendsRoomCode, setFriendsRoomCode] = useState("");
  const [friendsStatusMessage, setFriendsStatusMessage] = useState("");
  const [isFriendsSubmitting, setIsFriendsSubmitting] = useState(false);
  const { appState: hydratedAppState, accessMessage, isBootstrapping } =
    useHydratedGuestAppState(appState);
  const [isSoundOn, setIsSoundOn] = useSoundSetting();
  useSoundUnlock();
  useGlobalButtonClickSound();
  useLobbyBackgroundMusic(!isBootstrapping);
  useMenuBrowserBackExit();

  if (isBootstrapping) {
    return (
      <ProviderOpeningScreen
        message={
          isOperatorPlatformEnabled()
            ? "Connecting to game..."
            : "Loading game..."
        }
      />
    );
  }

  if (accessMessage) {
    return <OperatorAccessBlockedScreen message={accessMessage} />;
  }

  function handleModeSelect(modeKey) {
    if (modeKey === "friends") {
      setIsSettingsOpen(false);
      setFriendsStatusMessage("");
      setIsFriendsRoomOpen(true);
      return;
    }

    navigateToMode(router, modeKey, () => setIsSettingsOpen(false));
  }

  function handleCloseFriendsRoom() {
    if (isFriendsSubmitting) {
      return;
    }

    setFriendsStatusMessage("");
    setIsFriendsRoomOpen(false);
  }

  async function handleCreateFriendsRoom() {
    try {
      setIsFriendsSubmitting(true);
      setFriendsStatusMessage("Creating private room...");
      const activeSession = await ensureGuestSession(
        friendsDisplayName || hydratedAppState.profile.displayName,
      );

      await createPrivateRoomRequest(activeSession.sessionToken, {
        roomName: friendsRoomName,
        displayName: friendsDisplayName,
        maxPlayers: friendsMaxPlayers,
      });

      navigateToHref(router, PLAY_ROUTES.friends);
    } catch (error) {
      setFriendsStatusMessage(
        error.message || "Unable to create the private room.",
      );
      setIsFriendsSubmitting(false);
    }
  }

  async function handleJoinFriendsRoom() {
    try {
      if (!friendsRoomCode.trim()) {
        setFriendsStatusMessage("Enter a room code to join.");
        return;
      }

      setIsFriendsSubmitting(true);
      setFriendsStatusMessage("Joining private room...");
      const activeSession = await ensureGuestSession(
        friendsDisplayName || hydratedAppState.profile.displayName,
      );

      await joinPrivateRoomRequest(activeSession.sessionToken, {
        roomCode: friendsRoomCode.trim(),
        displayName: friendsDisplayName,
      });

      navigateToHref(router, PLAY_ROUTES.friends);
    } catch (error) {
      setFriendsStatusMessage(error.message || "Unable to join the room.");
      setIsFriendsSubmitting(false);
    }
  }

  return (
    <>
      <MenuScreen
        appState={hydratedAppState}
        onModeSelect={handleModeSelect}
        onOpenUtilities={() => setIsSettingsOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenWallet={undefined}
        overlay={
          <>
            {IS_FRIENDS_MODE_VISIBLE ? (
              <FriendsRoomModal
                isOpen={isFriendsRoomOpen}
                activeTab={friendsActiveTab}
                roomName={friendsRoomName}
                displayName={friendsDisplayName}
                maxPlayers={friendsMaxPlayers}
                onMaxPlayersChange={setFriendsMaxPlayers}
                roomCode={friendsRoomCode}
                statusMessage={friendsStatusMessage}
                isSubmitting={isFriendsSubmitting}
                onClose={handleCloseFriendsRoom}
                onChangeTab={(tab) => {
                  setFriendsStatusMessage("");
                  setFriendsActiveTab(tab);
                }}
                onRoomNameChange={setFriendsRoomName}
                onDisplayNameChange={setFriendsDisplayName}
                onRoomCodeChange={setFriendsRoomCode}
                onSubmitCreate={handleCreateFriendsRoom}
                onSubmitJoin={handleJoinFriendsRoom}
              />
            ) : null}
            <HomeSideDrawer
              isOpen={isSettingsOpen}
              profile={hydratedAppState.profile}
              wallet={hydratedAppState.wallet}
              isSoundOn={isSoundOn}
              onClose={() => setIsSettingsOpen(false)}
              onToggleSound={() => setIsSoundOn((current) => !current)}
              onOpenHistory={() => setIsHistoryOpen(true)}
              onStartMode={handleModeSelect}
            />
            <HistorySideDrawer
              isOpen={isHistoryOpen}
              history={hydratedAppState.history}
              onClose={() => setIsHistoryOpen(false)}
            />
          </>
        }
      />
    </>
  );
}

function PrivateRoomPageShell({ appState }) {
  const router = useRouter();
  const [isUtilityOpen, setIsUtilityOpen] = useState(false);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isLeavingRoom, setIsLeavingRoom] = useState(false);
  const [activeTab, setActiveTab] = useState("create");
  const [roomName, setRoomName] = useState("Weekend Table");
  const [displayName, setDisplayName] = useState(appState.profile.displayName);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [isStarting, setIsStarting] = useState(false);
  const [roomCode, setRoomCode] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [session, setSession] = useState(null);
  const [wallet, setWallet] = useState(appState.wallet);
  const [isSessionBootstrapping, setIsSessionBootstrapping] = useState(true);
  const [privateRoom, setPrivateRoom] = useState(null);
  const [match, setMatch] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const socketRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const pollTimeoutRef = useRef(null);
  const moveSyncTimeoutRef = useRef(null);
  const snapshotPollTimeoutRef = useRef(null);
  const forfeitSyncTimeoutRef = useRef(null);
  const latestSequenceRef = useRef(0);
  const settledMatchIdRef = useRef(null);
  const isLeavingRoomRef = useRef(false);
  const [isSubmittingMove, setIsSubmittingMove] = useState(false);
  const [rollingDiceUserId, setRollingDiceUserId] = useState(null);
  const [isMatchIntroComplete, setIsMatchIntroComplete] = useState(false);
  const privateMatchUserId = session?.userId ?? appState.profile.id;

  useLobbyBackgroundMusic(!isSessionBootstrapping && !match);

  useEffect(() => {
    setIsMatchIntroComplete(false);
  }, [match?.id]);

  const handlePotIntroComplete = useCallback(() => {
    setIsMatchIntroComplete(true);
  }, []);

  useOperatorGatewayConsoleLogs(session?.sessionToken);
  useGameplayTransitionSounds(match);
  useTurnWarningSound({
    match,
    now,
    userPlayerId: privateMatchUserId,
  });
  useBotRollingSnapshotSync({
    match,
    sessionToken: session?.sessionToken,
    setMatch,
    enabled: !isRealtimeConnected,
  });
  useOpponentForfeitSnapshotSync({
    match,
    userPlayerId: privateMatchUserId,
    sessionToken: session?.sessionToken,
    setMatch,
    timeoutRef: forfeitSyncTimeoutRef,
  });
  const returnToPrivateLobby = useCallback(async () => {
    if (!session?.sessionToken) return;
    try {
      const currentRoom = await fetchPrivateRoomState(session.sessionToken);
      if (!currentRoom) {
        setPrivateRoom(null);
        setMatch(null);
        setStatusMessage("You have left the room. Create or join another room.");
        return;
      }
      const room = normalizePrivateRoomState(currentRoom);
      // Settlement may still be completing. Keep the result until the lobby is ready.
      if (room.match?.phase === "finished") return;
      setPrivateRoom(room);
      setMatch(room.match ?? null);
      setCopiedCode(false);
      setIsSubmittingMove(false);
      setRollingDiceUserId(null);
      setStatusMessage("");
    } catch (error) {
      setStatusMessage(error.message || "Unable to return to the lobby. Retrying…");
    }
  }, [session?.sessionToken]);

  useEffect(() => {
    if (match?.phase !== "finished") return;
    let cancelled = false;
    let timerId;
    async function returnWhenReady() {
      await returnToPrivateLobby();
      if (!cancelled) timerId = window.setTimeout(returnWhenReady, 3000);
    }
    timerId = window.setTimeout(returnWhenReady, 8000);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [match?.id, match?.phase, returnToPrivateLobby]);
  useMatchResultSound(match, privateMatchUserId);

  useEffect(() => {
    latestSequenceRef.current = match?.sequence ?? 0;
  }, [match?.sequence]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, TURN_TICK_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function refreshWallet(sessionToken) {
      try {
        const walletOverview = await fetchWalletOverview(sessionToken);
        if (!cancelled) {
          setWallet(normalizeWalletResponse(walletOverview));
        }
      } catch {}
    }

    async function bootstrapPrivateRoom() {
      try {
        const activeSession = await ensureGuestSession(
          displayName || appState.profile.displayName,
        );

        if (cancelled) {
          return;
        }

        setSession(activeSession);
        setDisplayName(
          (currentName) => currentName || activeSession.displayName,
        );
        await refreshWallet(activeSession.sessionToken);

        if (!cancelled) {
          setIsSessionBootstrapping(false);
        }

        const currentRoom = await fetchPrivateRoomState(
          activeSession.sessionToken,
        );
        if (cancelled || !currentRoom) {
          return;
        }

        const normalizedRoom = normalizePrivateRoomState(currentRoom);
        setPrivateRoom(normalizedRoom);
        setCopiedCode(false);

        if (normalizedRoom.match) {
          setMatch(normalizedRoom.match);
          setStatusMessage("Syncing private table...");
        }
      } catch (error) {
        if (!cancelled) {
          setIsSessionBootstrapping(false);
          setStatusMessage(
            error.message || "Unable to connect to the private table.",
          );
        }
      }
    }

    bootstrapPrivateRoom();

    return () => {
      cancelled = true;
    };
  }, [appState.profile.displayName]);

  useEffect(() => {
    if (!session?.sessionToken || !privateRoom?.match?.id) {
      return undefined;
    }

    let cancelled = false;

    function clearRealtimeConnection() {
      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      if (socketRef.current) {
        const socket = socketRef.current;
        socketRef.current = null;
        // Drop handlers before close so intentional reconnects do not
        // schedule a second connectSocket from the old socket's onclose.
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      }
      setIsRealtimeConnected(false);
    }

    function connectSocket(websocketPath) {
      clearRealtimeConnection();

      const socket = new window.WebSocket(toWebSocketUrl(websocketPath));
      socketRef.current = socket;

      socket.onopen = () => {
        if (!cancelled && socketRef.current === socket) {
          setIsRealtimeConnected(true);
          setStatusMessage("");
        }
      };

      socket.onmessage = (event) => {
        if (socketRef.current !== socket) {
          return;
        }

        try {
          const envelope = JSON.parse(event.data);

          if (envelope.type === "match_snapshot" && envelope.match) {
            applyFreshMatch(setMatch, normalizeMatchSnapshot(envelope.match));
            setIsSubmittingMove(false);
            setStatusMessage("");
          }
        } catch {}
      };

      socket.onclose = () => {
        if (cancelled || socketRef.current !== socket) {
          return;
        }

        socketRef.current = null;
        setIsRealtimeConnected(false);
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connectSocket(websocketPath);
        }, ONLINE_SOCKET_RECONNECT_DELAY_MS);
      };

      socket.onerror = () => {
        if (!cancelled && socketRef.current === socket) {
          setIsRealtimeConnected(false);
        }
      };
    }

    async function syncMatchSnapshotIfSocketClosed() {
      const socket = socketRef.current;
      const isSocketOpen =
        socket && socket.readyState === window.WebSocket.OPEN;

      if (!isSocketOpen) {
        try {
          const latestMatch = await fetchMatchSnapshot(
            session.sessionToken,
            privateRoom.match.id,
          );

          if (!cancelled) {
            applyFreshMatch(setMatch, normalizeMatchSnapshot(latestMatch));
          }
        } catch {}
      }
    }

    connectSocket(privateRoom.websocketPath);
    snapshotPollTimeoutRef.current = window.setTimeout(
      syncMatchSnapshotIfSocketClosed,
      MATCH_SNAPSHOT_FALLBACK_POLL_MS,
    );

    return () => {
      cancelled = true;
      clearRealtimeConnection();

      if (snapshotPollTimeoutRef.current) {
        window.clearTimeout(snapshotPollTimeoutRef.current);
        snapshotPollTimeoutRef.current = null;
      }
    };
  }, [
    privateRoom?.match?.id,
    privateRoom?.websocketPath,
    session?.sessionToken,
  ]);

  useEffect(() => {
    if (!session?.sessionToken || !privateRoom || privateRoom.match) {
      return undefined;
    }

    let cancelled = false;

    async function refreshWallet(sessionToken) {
      try {
        const walletOverview = await fetchWalletOverview(sessionToken);
        if (!cancelled) {
          setWallet(normalizeWalletResponse(walletOverview));
        }
      } catch {}
    }

    async function pollRoom() {
      try {
        const currentRoom = await fetchPrivateRoomState(session.sessionToken);

        if (cancelled) {
          return;
        }

        if (!currentRoom) {
          setPrivateRoom(null);
          setMatch(null);
          setStatusMessage("");
          return;
        }

        const normalizedRoom = normalizePrivateRoomState(currentRoom);
        setPrivateRoom(normalizedRoom);

        if (normalizedRoom.match) {
          setMatch(normalizedRoom.match);
          setStatusMessage("Syncing private table...");
          await refreshWallet(session.sessionToken);
          return;
        }

        pollTimeoutRef.current = window.setTimeout(pollRoom, 2000);
      } catch (error) {
        if (!cancelled) {
          setStatusMessage(
            error.message || "Unable to refresh the private table.",
          );
          pollTimeoutRef.current = window.setTimeout(pollRoom, 2000);
        }
      }
    }

    pollTimeoutRef.current = window.setTimeout(pollRoom, 2000);

    return () => {
      cancelled = true;
      if (pollTimeoutRef.current) {
        window.clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
    };
  }, [privateRoom?.roomId, privateRoom?.match, session?.sessionToken]);

  useEffect(() => {
    if (!session?.sessionToken || !match?.id || match.phase !== "finished") {
      return undefined;
    }

    if (settledMatchIdRef.current === match.id) {
      return undefined;
    }

    settledMatchIdRef.current = match.id;
    let cancelled = false;

    async function refreshWalletAfterSettlement() {
      try {
        const walletOverview = await fetchWalletOverview(session.sessionToken);

        if (!cancelled) {
          setWallet(normalizeWalletResponse(walletOverview));
        }
      } catch {}
    }

    refreshWalletAfterSettlement();

    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.phase, session?.sessionToken]);

  useEffect(() => {
    if (!privateRoom || match) {
      setIsLeaveConfirmOpen(false);
      return undefined;
    }

    const pushGuardState = () => {
      window.history.pushState(
        {
          ...(window.history.state ?? {}),
          privateRoomGuard: true,
          stamp: Date.now(),
        },
        "",
        window.location.href,
      );
    };

    const handlePopState = () => {
      if (isLeavingRoomRef.current) {
        return;
      }

      setIsLeaveConfirmOpen(true);
      pushGuardState();
    };

    pushGuardState();
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [Boolean(privateRoom), Boolean(match)]);

  async function refreshWallet(sessionToken) {
    try {
      const walletOverview = await fetchWalletOverview(sessionToken);
      setWallet(normalizeWalletResponse(walletOverview));
    } catch {}
  }

  async function ensureActiveSession(preferredName) {
    const activeSession =
      session ??
      (await ensureGuestSession(preferredName || appState.profile.displayName));

    setSession(activeSession);
    return activeSession;
  }

  async function handleCreateRoom() {
    try {
      setStatusMessage("Creating private room...");
      const activeSession = await ensureActiveSession(displayName);
      const walletOverview = await fetchWalletOverview(activeSession.sessionToken);
      const nextWallet = normalizeWalletResponse(walletOverview);
      setWallet(nextWallet);
      const createdRoom = await createPrivateRoomRequest(
        activeSession.sessionToken,
        {
          roomName,
          displayName,
          maxPlayers,
        },
      );
      const normalizedRoom = normalizePrivateRoomState(createdRoom);
      setPrivateRoom(normalizedRoom);
      setMatch(normalizedRoom.match);
      setCopiedCode(false);
      setStatusMessage("");
      await refreshWallet(activeSession.sessionToken);
    } catch (error) {
      setStatusMessage(error.message || "Unable to create the private room.");
    }
  }

  async function handleJoinRoom() {
    try {
      setStatusMessage("Joining private room...");
      const activeSession = await ensureActiveSession(displayName);
      const joinedRoom = await joinPrivateRoomRequest(
        activeSession.sessionToken,
        {
          roomCode,
          displayName,
        },
      );
      const normalizedRoom = normalizePrivateRoomState(joinedRoom);
      setPrivateRoom(normalizedRoom);
      setMatch(normalizedRoom.match);
      setCopiedCode(false);
      setStatusMessage("");
      await refreshWallet(activeSession.sessionToken);
    } catch (error) {
      setStatusMessage(error.message || "Unable to join the private room.");
    }
  }

  async function handleCopyCode() {
    if (!privateRoom?.roomCode) {
      return;
    }

    try {
      await navigator.clipboard.writeText(privateRoom.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setStatusMessage("Unable to copy the room code on this device.");
    }
  }

  async function handleStartRoom() {
    if (!session?.sessionToken || isStarting) {
      return;
    }

    try {
      setIsStarting(true);
      setStatusMessage("Starting private table...");
      const startedRoom = await startPrivateRoomRequest(session.sessionToken);
      const normalizedRoom = normalizePrivateRoomState(startedRoom);
      setPrivateRoom(normalizedRoom);
      setMatch(normalizedRoom.match);
      await refreshWallet(session.sessionToken);
      setStatusMessage(normalizedRoom.match ? "Syncing private table..." : "");
    } catch (error) {
      setStatusMessage(error.message || "Unable to start the private table.");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleTransferHost(targetUserId) {
    if (!session?.sessionToken) {
      return;
    }

    try {
      setStatusMessage("Changing room host...");
      const updatedRoom = await transferPrivateRoomHost(
        session.sessionToken,
        targetUserId,
      );
      setPrivateRoom(normalizePrivateRoomState(updatedRoom));
      setStatusMessage("");
    } catch (error) {
      setStatusMessage(error.message || "Unable to change the host.");
    }
  }

  async function handleConfirmLeaveRoom() {
    if (isLeavingRoomRef.current) return;
    isLeavingRoomRef.current = true;
    setIsLeaveConfirmOpen(false);
    setIsUtilityOpen(false);
    setIsLeavingRoom(true);

    if (!session?.sessionToken) {
      navigateToMenu(router);
      return;
    }

    try {
      setStatusMessage("Leaving room...");
      await leavePrivateRoom(session.sessionToken);
    } catch (error) {
      // Room may already be gone; still send the player home.
      setStatusMessage(error.message || "Leaving room...");
    } finally {
      setIsLeaveConfirmOpen(false);
      navigateToMenu(router);
    }
  }

  async function handleSelectToken(tokenIndex) {
    if (!session?.sessionToken || !match?.id || isSubmittingMove) {
      return;
    }

    if (match.phase !== "awaiting-move" || match.currentTurnUserId !== session.userId) {
      return;
    }

    try {
      setIsSubmittingMove(true);
      const optimisticMatch = buildOptimisticTokenMove(
        match,
        tokenIndex,
        session.userId,
      );
      if (optimisticMatch) {
        applyFreshMatch(setMatch, optimisticMatch);
      }
      const updatedMatch = await submitMatchMove(
        session.sessionToken,
        match.id,
        tokenIndex,
      );
      const normalizedMatch = normalizeMatchSnapshot(updatedMatch);
      applyFreshMatch(setMatch, normalizedMatch);
      setStatusMessage("");
      setIsSubmittingMove(false);

      scheduleMatchSnapshotSync({
        timeoutRef: moveSyncTimeoutRef,
        sessionToken: session.sessionToken,
        matchId: match.id,
        minimumSequence: normalizedMatch.sequence,
        setMatch,
        enabled: !isRealtimeConnected,
      });
    } catch (error) {
      try {
        const latestMatch = await fetchMatchSnapshot(
          session.sessionToken,
          match.id,
        );
        applyFreshMatch(setMatch, normalizeMatchSnapshot(latestMatch));
      } catch {}
      setIsSubmittingMove(false);
      setStatusMessage(error.message || "Unable to move the selected token.");
    }
  }

  useEffect(() => {
    if (
      !isMatchIntroComplete ||
      !session?.sessionToken ||
      !match?.id ||
      isSubmittingMove ||
      match.phase !== "awaiting-move" ||
      match.currentTurnUserId !== session.userId
    ) {
      return undefined;
    }

    const forcedTokenIndex = resolveForcedAutoMoveToken(
      match.selectableTokenIndexes,
    );

    if (forcedTokenIndex == null) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      handleSelectToken(forcedTokenIndex);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMatchIntroComplete,
    isSubmittingMove,
    match?.currentTurnUserId,
    match?.id,
    match?.phase,
    match?.selectableTokenIndexes,
    match?.sequence,
    session?.sessionToken,
    session?.userId,
  ]);

  async function handleRollDice() {
    if (
      !isMatchIntroComplete ||
      !session?.sessionToken ||
      !match?.id ||
      match.phase !== "rolling" ||
      match.currentTurnUserId !== session.userId ||
      isSubmittingMove
    ) {
      return;
    }

    try {
      const rollStartedAt = Date.now();
      setRollingDiceUserId(session.userId);
      beginDiceRollSound();
      setIsSubmittingMove(true);
      const updatedMatch = await rollMatchDice(session.sessionToken, match.id);
      let normalizedMatch = normalizeMatchSnapshot(updatedMatch);
      applyFreshMatch(setMatch, normalizedMatch);
      setStatusMessage("");
      setIsSubmittingMove(false);

      const forcedTokenIndex = resolveForcedAutoMoveToken(
        normalizedMatch.selectableTokenIndexes,
      );
      if (
        normalizedMatch.phase === "awaiting-move" &&
        forcedTokenIndex != null &&
        normalizedMatch.currentTurnUserId === session.userId
      ) {
        setIsSubmittingMove(true);
        const movedMatch = await submitMatchMove(
          session.sessionToken,
          match.id,
          forcedTokenIndex,
        );
        normalizedMatch = normalizeMatchSnapshot(movedMatch);
        applyFreshMatch(setMatch, normalizedMatch);
        setIsSubmittingMove(false);
      }

      await waitForMinimumDuration(rollStartedAt, DICE_ROLL_MIN_SPIN_MS);

      scheduleMatchSnapshotSync({
        timeoutRef: moveSyncTimeoutRef,
        sessionToken: session.sessionToken,
        matchId: match.id,
        minimumSequence: normalizedMatch.sequence,
        setMatch,
        enabled: !isRealtimeConnected,
      });
    } catch (error) {
      setStatusMessage(error.message || "Unable to roll the dice.");
    } finally {
      setRollingDiceUserId(null);
      setIsSubmittingMove(false);
    }
  }

  const composedAppState = useMemo(
    () => ({
      ...buildRuntimeAppState(appState, session, wallet),
      liveMatch: match ?? appState.liveMatch,
    }),
    [appState, match, session, wallet],
  );
  const turnProgress = match?.turnDeadlineAt
    ? Math.max(
        0,
        Math.min(
          1,
          (new Date(match.turnDeadlineAt).getTime() - now) /
            ((match.turnTimeoutSeconds ?? 30) * 1000),
        ),
      )
    : 0;

  function handleSelectPanel(panel) {
    navigateToPanel(router, panel, () => setIsUtilityOpen(false));
  }

  function handleModeSelect(modeKey) {
    navigateToMode(router, modeKey, () => setIsUtilityOpen(false));
  }

  return (
    <>
      {isSessionBootstrapping ? (
        <BoardTransitionScreen
          appState={composedAppState}
          title="Loading Room"
          statusMessage={statusMessage || "Connecting to private table..."}
        />
      ) : isLeavingRoom ? (
        <BoardTransitionScreen
          appState={composedAppState}
          title="Leaving Room"
          statusMessage={statusMessage || "Leaving room..."}
        />
      ) : match ? (
        <BoardScreen
          appState={composedAppState}
          match={match}
          turnProgress={turnProgress}
          userPlayerId={session?.userId ?? composedAppState.profile.id}
          statusMessage={statusMessage}
          rollingDiceUserId={rollingDiceUserId}
          onSelectToken={handleSelectToken}
          onRollDice={handleRollDice}
          onLeave={() => setIsLeaveConfirmOpen(true)}
          onOpenUtilities={() => setIsUtilityOpen(true)}
          onOpenWallet={undefined}
          onOpenHistory={() => {}}
          onPotIntroComplete={handlePotIntroComplete}
        />
      ) : privateRoom ? (
        <PrivateRoomLobbyScreen
          appState={composedAppState}
          room={privateRoom}
          session={session}
          statusMessage={statusMessage}
          copiedCode={copiedCode}
          isStarting={isStarting}
          onBack={() => setIsLeaveConfirmOpen(true)}
          onCopyCode={handleCopyCode}
          onStart={handleStartRoom}
          onTransferHost={handleTransferHost}
          onLeave={() => setIsLeaveConfirmOpen(true)}
          onOpenWallet={undefined}
          onOpenHistory={() => {}}
        />
      ) : (
        <PrivateRoomSetupScreen
          appState={composedAppState}
          activeTab={activeTab}
          roomName={roomName}
          displayName={displayName}
          maxPlayers={maxPlayers}
          onMaxPlayersChange={setMaxPlayers}
          roomCode={roomCode}
          statusMessage={statusMessage}
          onBack={() => navigateToMenu(router)}
          onChangeTab={setActiveTab}
          onRoomNameChange={setRoomName}
          onDisplayNameChange={setDisplayName}
          onRoomCodeChange={setRoomCode}
          onSubmitCreate={handleCreateRoom}
          onSubmitJoin={handleJoinRoom}
          onOpenUtilities={() => setIsUtilityOpen(true)}
          onOpenWallet={undefined}
          onOpenHistory={() => {}}
        />
      )}

      <UtilitySheet
        isOpen={isUtilityOpen}
        onClose={() => setIsUtilityOpen(false)}
        onSelectPanel={handleSelectPanel}
        onStartMode={handleModeSelect}
      />

      <ConfirmDialog
        isOpen={isLeaveConfirmOpen}
        title="Leave Private Room?"
        confirmLabel="Leave Room"
        cancelLabel="Stay in Room"
        message={
          match
            ? getLeaveActiveMatchMessage({
                isPrivate: true,
                activeHumanCount: countActiveHumanPlayers(match.players),
                activePlayerCount: countActivePlayers(match.players),
              })
            : "If you leave now, you will exit the private room and no entry fee will be deducted."
        }
        onConfirm={handleConfirmLeaveRoom}
        onCancel={() => setIsLeaveConfirmOpen(false)}
      />
      <MatchResultDialog
        match={match}
        userPlayerId={privateMatchUserId}
        userDisplayName={
          displayName ||
          session?.displayName ||
          composedAppState?.profile?.displayName ||
          appState.profile.displayName
        }
        onGoHome={handleConfirmLeaveRoom}
        onStartNewGame={returnToPrivateLobby}
        newGameLabel="Back to Lobby"
        lobbyNotice={statusMessage || "Returning to your friends’ lobby shortly…"}
      />
    </>
  );
}

function formatLevelRupees(amount) {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value)) return "₹0";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function formatWalletBalancePill(amount) {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString("en-IN");
}

function OnlineLevelSelectScreen({
  appState,
  maxPlayers,
  onSelectLevel,
  onSwitchPlayers,
  onGoHome,
}) {
  const [levels, setLevels] = useState([]);
  const [wallet, setWallet] = useState(appState.wallet);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setErrorMessage("");
      setNoticeMessage("");
      try {
        const [levelsPayload, sessionResult] = await Promise.all([
          fetchGameLevels(maxPlayers),
          ensureGuestSession(appState.profile.displayName).catch(() => null),
        ]);

        if (!cancelled) {
          setLevels(Array.isArray(levelsPayload?.levels) ? levelsPayload.levels : []);
        }

        if (sessionResult?.sessionToken) {
          try {
            const overview = await fetchWalletOverview(sessionResult.sessionToken);
            if (!cancelled) {
              setWallet(normalizeWalletResponse(overview));
            }
          } catch {}
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error.message || "Unable to load game levels.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [appState.profile.displayName, maxPlayers]);

  function handleJoinClick(level) {
    const balance = Number(wallet?.availableBalance ?? 0);
    if (balance < level.entryFee) {
      setNoticeMessage(
        `Insufficient wallet balance. You need ${formatLevelRupees(level.entryFee)} to join ${level.name}.`,
      );
      return;
    }
    setNoticeMessage("");
    onSelectLevel(level);
  }

  return (
    <main className="viewport-shell">
      <section className="portrait-device level-select-page">
        <header className="level-select-header">
          <div className="level-select-brand">
            <img
              src="/assets/brand.webp"
              alt="Ludo"
              className="level-select-logo"
              draggable={false}
            />
          </div>

          <div className="level-select-wallet" aria-label="Wallet balance">
            <span className="level-select-wallet-icon" aria-hidden="true">
              <WalletIcon />
            </span>
            <span className="level-select-wallet-value">
              {formatWalletBalancePill(wallet?.availableBalance)}
            </span>
          </div>

          <button
            type="button"
            className="level-select-home-button"
            onClick={onGoHome}
            aria-label="Back to home"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-6h3v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
          </button>
        </header>

        <div className="level-select-mode-bar" role="tablist" aria-label="Player mode">
          <button
            type="button"
            role="tab"
            aria-selected={maxPlayers === 2}
            className={`level-select-mode-pill ${maxPlayers === 2 ? "is-active" : ""}`}
            onClick={() => onSwitchPlayers(2)}
          >
            2 Player
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={maxPlayers === 4}
            className={`level-select-mode-pill ${maxPlayers === 4 ? "is-active" : ""}`}
            onClick={() => onSwitchPlayers(4)}
          >
            4 Player
          </button>
        </div>

        {noticeMessage ? (
          <div className="level-select-banner is-warning" role="alert">
            {noticeMessage}
          </div>
        ) : null}

        {errorMessage ? (
          <div className="level-select-banner is-error" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="level-select-list">
          {isLoading ? (
            <div className="level-select-empty">Loading levels…</div>
          ) : levels.length === 0 ? (
            <div className="level-select-empty">
              No {maxPlayers}-player levels are available right now.
            </div>
          ) : (
            levels.map((level) => {
              const prizePool =
                level.prizePool ??
                (maxPlayers === 2 ? level.prizePool2p : level.prizePool4p) ??
                level.entryFee * maxPlayers;
              return (
                <article
                  key={level.id}
                  className="level-card level-card-blue"
                >
                  <div className="level-card-left">
                    <h2 className="level-card-title">{level.name}</h2>
                    <div className="level-card-entry-pill">
                      <CoinChipIcon className="level-card-coin" />
                      <div className="level-card-entry-copy">
                        <span className="level-card-entry-label">Entry Fees</span>
                        <strong className="level-card-entry-value">
                          {formatLevelRupees(level.entryFee)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="level-card-right">
                    <div className="level-card-prize">
                      <span className="level-card-prize-label">Prize Pool</span>
                      <strong className="level-card-prize-value">
                        {formatLevelRupees(prizePool)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="level-card-join-button"
                      onClick={() => handleJoinClick(level)}
                    >
                      <span>JOIN NOW</span>
                      <span className="level-card-join-arrow" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none">
                          <path
                            d="M6 3.5L10.5 8L6 12.5"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}

export function OnlineLevelsPageShell({ appState = mockBootState }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const playersParam = searchParams.get("players");
  const maxPlayers = playersParam === "4" ? 4 : 2;

  useSoundUnlock();
  useGlobalButtonClickSound();

  return (
    <OnlineLevelSelectScreen
      appState={appState}
      maxPlayers={maxPlayers}
      onSelectLevel={(level) => {
        navigateToHref(
          router,
          `/play/online/?players=${maxPlayers}&levelId=${encodeURIComponent(level.id)}&entryFee=${level.entryFee}`,
        );
      }}
      onSwitchPlayers={(nextPlayers) => {
        navigateToHref(router, `/levels/?players=${nextPlayers}`, {
          replace: true,
        });
      }}
      onGoHome={() => navigateToMenu(router)}
    />
  );
}

function OnlineBoardPageShell({ appState, configuredMaxPlayers }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const playersParam = searchParams.get("players");
  const levelIdParam = searchParams.get("levelId")?.trim() || "";
  const entryFeeParam = Number(searchParams.get("entryFee"));
  const hasExplicitPlayerCount =
    configuredMaxPlayers === 2 ||
    configuredMaxPlayers === 4 ||
    playersParam === "2" ||
    playersParam === "4";
  const hasSelectedLevel = Boolean(levelIdParam);
  const maxPlayers =
    configuredMaxPlayers === 2 || playersParam === "2" ? 2 : 4;
  const selectedEntryFee =
    Number.isFinite(entryFeeParam) && entryFeeParam > 0
      ? entryFeeParam
      : DEFAULT_ONLINE_ENTRY_FEE;
  const [isUtilityOpen, setIsUtilityOpen] = useState(false);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isOnlineBootstrapping, setIsOnlineBootstrapping] = useState(
    hasExplicitPlayerCount && hasSelectedLevel,
  );
  const [isLeavingOnlineRoom, setIsLeavingOnlineRoom] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [statusMessage, setStatusMessage] = useState("");
  const [session, setSession] = useState(null);
  const [wallet, setWallet] = useState(appState.wallet);
  const [isSessionBootstrapping, setIsSessionBootstrapping] = useState(
    hasExplicitPlayerCount && hasSelectedLevel,
  );
  const [lobbyRoom, setLobbyRoom] = useState(null);
  const [match, setMatch] = useState(null);
  const [onlineRestartKey, setOnlineRestartKey] = useState(0);
  const [isSubmittingMove, setIsSubmittingMove] = useState(false);
  const [rollingDiceUserId, setRollingDiceUserId] = useState(null);
  const [isMatchIntroComplete, setIsMatchIntroComplete] = useState(false);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [isMatchRevealPending, setIsMatchRevealPending] = useState(false);
  const socketRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const moveSyncTimeoutRef = useRef(null);
  const lobbyPollTimeoutRef = useRef(null);
  const revealTimeoutRef = useRef(null);
  const snapshotPollTimeoutRef = useRef(null);
  const forfeitSyncTimeoutRef = useRef(null);
  const latestSequenceRef = useRef(match?.sequence ?? 0);
  const settledMatchIdRef = useRef(null);
  const isLeavingOnlineRoomRef = useRef(false);
  const lobbyStartingSinceRef = useRef(null);
  const hasVisibleLobbyRef = useRef(false);
  const hasActiveOnlineSession = Boolean(
    lobbyRoom || (match?.id && match.phase !== "finished"),
  );
  const onlineUserPlayerId = session?.userId ?? appState.profile.id;
  const pendingLobbyRoom = useMemo(
    () => ({
      roomId: "",
      roomCode: "",
      status: "WAITING",
      maxPlayers,
      entryFee: selectedEntryFee,
      realPlayerCount: 1,
      seats: [],
      waitingDeadlineAt: null,
    }),
    [maxPlayers, selectedEntryFee],
  );

  useLobbyBackgroundMusic(
    !isSessionBootstrapping &&
      (isOnlineBootstrapping || (!lobbyRoom && !match)) &&
      !isLeavingOnlineRoom,
  );

  useEffect(() => {
    setIsMatchIntroComplete(false);
  }, [match?.id]);

  const handlePotIntroComplete = useCallback(() => {
    setIsMatchIntroComplete(true);
  }, []);

  useOperatorGatewayConsoleLogs(session?.sessionToken);
  useGameplayTransitionSounds(match);
  useTurnWarningSound({
    match,
    now,
    userPlayerId: onlineUserPlayerId,
  });
  useBotRollingSnapshotSync({
    match,
    sessionToken: session?.sessionToken,
    setMatch,
    enabled: !isRealtimeConnected,
  });
  useOpponentForfeitSnapshotSync({
    match,
    userPlayerId: onlineUserPlayerId,
    sessionToken: session?.sessionToken,
    setMatch,
    timeoutRef: forfeitSyncTimeoutRef,
  });
  const returnToMenu = useCallback(() => {
    navigateToMenu(router);
  }, [router]);
  const startNewOnlineGame = useCallback(() => {
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
    hasVisibleLobbyRef.current = false;
    setIsMatchRevealPending(false);
    setLobbyRoom(null);
    setMatch(null);
    setStatusMessage("");
    setIsOnlineBootstrapping(true);
    settledMatchIdRef.current = null;
    setOnlineRestartKey((currentKey) => currentKey + 1);
    const nextRoute = levelIdParam
      ? `/play/online/?players=${maxPlayers}&levelId=${encodeURIComponent(levelIdParam)}&entryFee=${selectedEntryFee}`
      : `/levels/?players=${maxPlayers}`;
    navigateToHref(router, nextRoute, { replace: true });
  }, [levelIdParam, maxPlayers, router, selectedEntryFee]);
  useMatchResultSound(match, onlineUserPlayerId);

  useEffect(() => {
    if (hasExplicitPlayerCount) {
      return;
    }

    // Platform launches often hit /play/online without players=2|4.
    // Send users to the mode selection menu instead of defaulting to 4-player.
    navigateToMenu(router);
  }, [hasExplicitPlayerCount, router]);

  useEffect(() => {
    latestSequenceRef.current = match?.sequence ?? 0;
  }, [match?.sequence]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, TURN_TICK_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!hasExplicitPlayerCount || !hasSelectedLevel) {
      return undefined;
    }

    setIsOnlineBootstrapping(true);
    setIsSessionBootstrapping(true);

    let cancelled = false;

    function clearRealtimeConnection() {
      if (moveSyncTimeoutRef.current) {
        window.clearTimeout(moveSyncTimeoutRef.current);
        moveSyncTimeoutRef.current = null;
      }

      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      if (lobbyPollTimeoutRef.current) {
        window.clearTimeout(lobbyPollTimeoutRef.current);
        lobbyPollTimeoutRef.current = null;
      }

      if (revealTimeoutRef.current) {
        window.clearTimeout(revealTimeoutRef.current);
        revealTimeoutRef.current = null;
      }

      if (socketRef.current) {
        const socket = socketRef.current;
        socketRef.current = null;
        // Drop handlers before close so intentional reconnects do not
        // schedule a second connectSocket from the old socket's onclose.
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      }
      setIsRealtimeConnected(false);
    }

    function connectSocket(websocketPath) {
      clearRealtimeConnection();

      const socket = new window.WebSocket(toWebSocketUrl(websocketPath));
      socketRef.current = socket;

      socket.onopen = () => {
        if (!cancelled && socketRef.current === socket) {
          setIsRealtimeConnected(true);
          setStatusMessage("");
        }
      };

      socket.onmessage = (event) => {
        if (socketRef.current !== socket) {
          return;
        }

        try {
          const envelope = JSON.parse(event.data);

          if (envelope.type === "match_snapshot" && envelope.match) {
            applyFreshMatch(setMatch, normalizeMatchSnapshot(envelope.match));
            setIsSubmittingMove(false);
            setStatusMessage("");
          }
        } catch {}
      };

      socket.onclose = () => {
        if (cancelled || socketRef.current !== socket) {
          return;
        }

        socketRef.current = null;
        setIsRealtimeConnected(false);
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connectSocket(websocketPath);
        }, ONLINE_SOCKET_RECONNECT_DELAY_MS);
      };

      socket.onerror = () => {
        if (!cancelled && socketRef.current === socket) {
          setIsRealtimeConnected(false);
        }
      };
    }

    async function refreshWallet(sessionToken) {
      try {
        const walletOverview = await fetchWalletOverview(sessionToken);
        if (!cancelled) {
          setWallet(normalizeWalletResponse(walletOverview));
        }
      } catch {}
    }

    async function pollLobby(sessionToken) {
      try {
        const response = await joinOnlineMatch(
          sessionToken,
          maxPlayers,
          levelIdParam || null,
        );

        if (cancelled) {
          return;
        }

        if (response.match && response.websocketPath) {
          const normalizedMatch = normalizeMatchSnapshot(response.match);
          const matchSeats = normalizedMatch.players.map((player) => ({
            userId: player.id,
            displayName: player.name,
            color: player.color,
            isBot: Boolean(player.isBot),
          }));
          const revealSeats =
            Array.isArray(response.room?.seats) && response.room.seats.length > 1
              ? response.room.seats
              : matchSeats;

          if (hasVisibleLobbyRef.current) {
            const revealRoom = {
              ...(response.room ?? {}),
              status: "STARTING",
              maxPlayers:
                response.room?.maxPlayers ?? normalizedMatch.players.length,
              seats: revealSeats,
              realPlayerCount: Math.max(
                1,
                revealSeats.filter((seat) => !seat.isBot).length,
              ),
              occupiedSeats: revealSeats.length,
              hasBots: revealSeats.some((seat) => seat.isBot),
              waitingDeadlineAt: null,
            };

            setIsMatchRevealPending(true);
            setLobbyRoom(revealRoom);
            setIsOnlineBootstrapping(false);
            setStatusMessage("");
            settledMatchIdRef.current = null;
            await refreshWallet(sessionToken);

            if (cancelled || isLeavingOnlineRoomRef.current) {
              return;
            }

            if (revealTimeoutRef.current) {
              window.clearTimeout(revealTimeoutRef.current);
            }
            revealTimeoutRef.current = window.setTimeout(() => {
              revealTimeoutRef.current = null;
              if (cancelled || isLeavingOnlineRoomRef.current) {
                return;
              }
              hasVisibleLobbyRef.current = false;
              setIsMatchRevealPending(false);
              setLobbyRoom(null);
              applyFreshMatch(setMatch, normalizedMatch);
              setStatusMessage("Syncing live match...");
              connectSocket(response.websocketPath);
            }, ONLINE_LOBBY_BOT_REVEAL_MS);
            return;
          }

          hasVisibleLobbyRef.current = false;
          setIsMatchRevealPending(false);
          setLobbyRoom(null);
          applyFreshMatch(setMatch, normalizedMatch);
          setIsOnlineBootstrapping(false);
          settledMatchIdRef.current = null;
          await refreshWallet(sessionToken);
          if (!cancelled) {
            setStatusMessage("Syncing live match...");
            connectSocket(response.websocketPath);
          }
          return;
        }

        hasVisibleLobbyRef.current = Boolean(response.room);
        setIsMatchRevealPending(false);
        setLobbyRoom(response.room);
        setMatch(null);
        setIsOnlineBootstrapping(false);

        const lobbyRoomId = response.room?.roomId ?? response.room?.id;
        const roomStatus = String(response.room?.status || "").toUpperCase();
        const startFailureMessage =
          response.startFailureMessage || response.room?.startFailureMessage || "";

        if (startFailureMessage) {
          console.error("[Ludo online lobby] Match start failed", {
            roomId: lobbyRoomId,
            status: roomStatus,
            message: startFailureMessage,
          });
          setStatusMessage(startFailureMessage);
          await refreshWallet(sessionToken);

          if (isSessionExpiredError({ message: startFailureMessage })) {
            setLobbyRoom(null);
            setMatch(null);
            const closeUrl = getLaunchCloseUrl();
            if (closeUrl) {
              exitGame(closeUrl);
            } else {
              navigateToMenu(router);
            }
            return;
          }

          if (roomStatus === "FINISHED") {
            lobbyStartingSinceRef.current = null;
            return;
          }
        } else if (roomStatus === "FINISHED") {
          lobbyStartingSinceRef.current = null;
          setStatusMessage("Lobby closed before the match could start.");
          await refreshWallet(sessionToken);
          return;
        } else if (isOnlineLobbyStarting(response.room)) {
          if (!lobbyStartingSinceRef.current) {
            lobbyStartingSinceRef.current = Date.now();
          }
          const stuckForMs = Date.now() - lobbyStartingSinceRef.current;
          if (stuckForMs >= ONLINE_LOBBY_STUCK_STARTING_MS) {
            // Do not leave/recreate rooms here — that caused a lobby room-code loop.
            // Keep polling the same seat and let the server hung-start recovery finish.
            console.warn("[Ludo online lobby] Starting state still pending; keeping seat", {
              roomId: lobbyRoomId,
              roomCode: response.room?.roomCode,
              stuckForMs,
            });
            setStatusMessage("Still starting match — please wait...");
          } else {
            setStatusMessage("Starting match...");
          }
        } else {
          lobbyStartingSinceRef.current = null;
          const waitingDeadlineMs = response.room?.waitingDeadlineAt
            ? new Date(response.room.waitingDeadlineAt).getTime()
            : null;
          const timerElapsed =
            waitingDeadlineMs == null || waitingDeadlineMs <= Date.now();
          setStatusMessage(
            timerElapsed ? "Preparing players..." : "",
          );
        }

        lobbyPollTimeoutRef.current = window.setTimeout(() => {
          pollLobby(sessionToken);
        }, resolveOnlineLobbyPollDelayMs(response.room, response.match));
      } catch (error) {
        if (!cancelled) {
          console.error("[Ludo online lobby] Failed to poll or start online match", {
            message: error.message,
            details: error.details,
          });
          setIsOnlineBootstrapping(false);
          setStatusMessage(
            error.message || "Unable to connect to the game server.",
          );
          // Halt wagering immediately if the operator session is invalid/expired (ERR-0011/0012/0013).
          if (isSessionExpiredError(error)) {
            setLobbyRoom(null);
            setMatch(null);
            const closeUrl = getLaunchCloseUrl();
            if (closeUrl) {
              exitGame(closeUrl);
            } else {
              navigateToMenu(router);
            }
            return;
          }
          // Do not keep retrying when the player cannot afford the entry fee or lobby closed.
          if (
            isInsufficientBalanceError(error) ||
            String(error?.message || "").toLowerCase().includes("unable to start match") ||
            String(error?.message || "").toLowerCase().includes("operator wallet session")
          ) {
            setLobbyRoom(null);
            setMatch(null);
            navigateToHref(
              router,
              maxPlayers === 2 ? PLAY_ROUTES.online2 : PLAY_ROUTES.online4,
              { replace: true },
            );
            return;
          }
          lobbyPollTimeoutRef.current = window.setTimeout(() => {
            pollLobby(sessionToken);
          }, ONLINE_LOBBY_POLL_MS);
        }
      }
    }

    async function bootstrapOnlineMatch() {
      try {
        const activeSession = await ensureGuestSession(
          appState.profile.displayName,
        );

        if (cancelled) {
          return;
        }

        setSession(activeSession);
        const walletOverview = await fetchWalletOverview(
          activeSession.sessionToken,
        );
        const nextWallet = normalizeWalletResponse(walletOverview);
        if (!cancelled) {
          setWallet(nextWallet);
          setIsSessionBootstrapping(false);
        }

        const entryFee = selectedEntryFee;
        if ((nextWallet.availableBalance ?? 0) < entryFee) {
          if (!cancelled) {
            setIsOnlineBootstrapping(false);
            setLobbyRoom(null);
            setMatch(null);
            setStatusMessage(
              `Insufficient wallet balance. You need ${entryFee} coins to join. Current balance: ${nextWallet.availableBalance ?? 0}.`,
            );
            navigateToHref(
              router,
              maxPlayers === 2 ? PLAY_ROUTES.online2 : PLAY_ROUTES.online4,
              { replace: true },
            );
          }
          return;
        }

        await pollLobby(activeSession.sessionToken);
        await refreshWallet(activeSession.sessionToken);
      } catch (error) {
        if (!cancelled) {
          setIsSessionBootstrapping(false);
          setIsOnlineBootstrapping(false);
          if (error.message === OPERATOR_PLATFORM_ACCESS_MESSAGE) {
            navigateToMenu(router);
            return;
          }
          setStatusMessage(
            error.message || "Unable to connect to the game server.",
          );
        }
      }
    }

    bootstrapOnlineMatch();

    return () => {
      cancelled = true;
      clearRealtimeConnection();

      if (snapshotPollTimeoutRef.current) {
        window.clearTimeout(snapshotPollTimeoutRef.current);
        snapshotPollTimeoutRef.current = null;
      }
    };
  }, [
    appState.profile.displayName,
    hasExplicitPlayerCount,
    hasSelectedLevel,
    levelIdParam,
    maxPlayers,
    onlineRestartKey,
    router,
    selectedEntryFee,
  ]);

  useEffect(() => {
    if (!session?.sessionToken || !match?.id || lobbyRoom) {
      return undefined;
    }

    let cancelled = false;

    async function syncSnapshotIfSocketClosed() {
      const socket = socketRef.current;
      const isSocketOpen =
        socket && socket.readyState === window.WebSocket.OPEN;

      if (!isSocketOpen) {
        try {
          const latestMatch = await fetchMatchSnapshot(
            session.sessionToken,
            match.id,
          );

          if (!cancelled) {
            applyFreshMatch(setMatch, normalizeMatchSnapshot(latestMatch));
          }
        } catch {}
      }
    }

    snapshotPollTimeoutRef.current = window.setTimeout(
      syncSnapshotIfSocketClosed,
      MATCH_SNAPSHOT_FALLBACK_POLL_MS,
    );

    return () => {
      cancelled = true;

      if (snapshotPollTimeoutRef.current) {
        window.clearTimeout(snapshotPollTimeoutRef.current);
        snapshotPollTimeoutRef.current = null;
      }
    };
  }, [lobbyRoom, match?.id, session?.sessionToken]);

  useEffect(() => {
    if (!session?.sessionToken || !match?.id || match.phase !== "finished") {
      return;
    }

    if (settledMatchIdRef.current === match.id) {
      return;
    }

    settledMatchIdRef.current = match.id;

    let cancelled = false;

    async function refreshWalletAfterSettlement() {
      try {
        const walletOverview = await fetchWalletOverview(session.sessionToken);

        if (!cancelled) {
          setWallet(normalizeWalletResponse(walletOverview));
        }
      } catch {}
    }

    refreshWalletAfterSettlement();

    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.phase, session?.sessionToken]);

  useEffect(() => {
    if (!hasActiveOnlineSession) {
      setIsLeaveConfirmOpen(false);
      return undefined;
    }

    if (typeof window === "undefined") {
      return undefined;
    }

    const pushGuardState = () => {
      window.history.pushState(
        {
          ...(window.history.state ?? {}),
          onlineRoomGuard: true,
          stamp: Date.now(),
        },
        "",
        window.location.href,
      );
    };

    const handlePopState = () => {
      if (isLeavingOnlineRoomRef.current) {
        return;
      }

      setIsLeaveConfirmOpen(true);
      pushGuardState();
    };

    pushGuardState();
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [hasActiveOnlineSession]);

  useEffect(() => {
    if (!hasActiveOnlineSession || typeof window === "undefined") {
      return undefined;
    }

    const handleBeforeUnload = (event) => {
      if (isLeavingOnlineRoomRef.current) {
        return undefined;
      }

      event.preventDefault();
      event.returnValue = "";
      return "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasActiveOnlineSession]);

  async function handleSelectToken(tokenIndex) {
    if (!session?.sessionToken || !match?.id || isSubmittingMove) {
      return;
    }

    if (match.phase !== "awaiting-move" || match.currentTurnUserId !== session.userId) {
      return;
    }

    try {
      setIsSubmittingMove(true);
      const optimisticMatch = buildOptimisticTokenMove(
        match,
        tokenIndex,
        session.userId,
      );
      if (optimisticMatch) {
        applyFreshMatch(setMatch, optimisticMatch);
      }
      const updatedMatch = await submitMatchMove(
        session.sessionToken,
        match.id,
        tokenIndex,
      );
      const normalizedMatch = normalizeMatchSnapshot(updatedMatch);
      applyFreshMatch(setMatch, normalizedMatch);
      setStatusMessage("");
      setIsSubmittingMove(false);

      scheduleMatchSnapshotSync({
        timeoutRef: moveSyncTimeoutRef,
        sessionToken: session.sessionToken,
        matchId: match.id,
        minimumSequence: normalizedMatch.sequence,
        setMatch,
        enabled: !isRealtimeConnected,
      });
    } catch (error) {
      try {
        const latestMatch = await fetchMatchSnapshot(
          session.sessionToken,
          match.id,
        );
        applyFreshMatch(setMatch, normalizeMatchSnapshot(latestMatch));
      } catch {}
      setIsSubmittingMove(false);
      setStatusMessage(error.message || "Unable to move the selected token.");
    }
  }

  useEffect(() => {
    if (
      !isMatchIntroComplete ||
      !session?.sessionToken ||
      !match?.id ||
      isSubmittingMove ||
      match.phase !== "awaiting-move" ||
      match.currentTurnUserId !== session.userId
    ) {
      return undefined;
    }

    const forcedTokenIndex = resolveForcedAutoMoveToken(
      match.selectableTokenIndexes,
    );

    if (forcedTokenIndex == null) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      handleSelectToken(forcedTokenIndex);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMatchIntroComplete,
    isSubmittingMove,
    match?.currentTurnUserId,
    match?.id,
    match?.phase,
    match?.selectableTokenIndexes,
    match?.sequence,
    session?.sessionToken,
    session?.userId,
  ]);

  async function handleRollDice() {
    if (
      !isMatchIntroComplete ||
      !session?.sessionToken ||
      !match?.id ||
      match.phase !== "rolling" ||
      match.currentTurnUserId !== session.userId ||
      isSubmittingMove
    ) {
      return;
    }

    try {
      const rollStartedAt = Date.now();
      setRollingDiceUserId(session.userId);
      beginDiceRollSound();
      setIsSubmittingMove(true);
      const updatedMatch = await rollMatchDice(session.sessionToken, match.id);
      let normalizedMatch = normalizeMatchSnapshot(updatedMatch);
      applyFreshMatch(setMatch, normalizedMatch);
      setStatusMessage("");
      setIsSubmittingMove(false);

      const forcedTokenIndex = resolveForcedAutoMoveToken(
        normalizedMatch.selectableTokenIndexes,
      );
      if (
        normalizedMatch.phase === "awaiting-move" &&
        forcedTokenIndex != null &&
        normalizedMatch.currentTurnUserId === session.userId
      ) {
        setIsSubmittingMove(true);
        const movedMatch = await submitMatchMove(
          session.sessionToken,
          match.id,
          forcedTokenIndex,
        );
        normalizedMatch = normalizeMatchSnapshot(movedMatch);
        applyFreshMatch(setMatch, normalizedMatch);
        setIsSubmittingMove(false);
      }

      await waitForMinimumDuration(rollStartedAt, DICE_ROLL_MIN_SPIN_MS);

      scheduleMatchSnapshotSync({
        timeoutRef: moveSyncTimeoutRef,
        sessionToken: session.sessionToken,
        matchId: match.id,
        minimumSequence: normalizedMatch.sequence,
        setMatch,
        enabled: !isRealtimeConnected,
      });
    } catch (error) {
      setStatusMessage(error.message || "Unable to roll the dice.");
    } finally {
      setRollingDiceUserId(null);
      setIsSubmittingMove(false);
    }
  }

  const composedAppState = useMemo(
    () => ({
      ...buildRuntimeAppState(appState, session, wallet),
      liveMatch: match,
    }),
    [appState, match, session, wallet],
  );
  const turnProgress = match?.turnDeadlineAt
    ? Math.max(
        0,
        Math.min(
          1,
          (new Date(match.turnDeadlineAt).getTime() - now) /
            ((match.turnTimeoutSeconds ?? 30) * 1000),
        ),
      )
    : 0;
  const lobbyCountdownMs = lobbyRoom?.waitingDeadlineAt
    ? new Date(lobbyRoom.waitingDeadlineAt).getTime() - now
    : 0;

  function handleSelectPanel(panel) {
    navigateToPanel(router, panel, () => setIsUtilityOpen(false));
  }

  function handleModeSelect(modeKey) {
    navigateToMode(router, modeKey, () => setIsUtilityOpen(false));
  }

  function handleRequestLeaveOnlineRoom() {
    setIsUtilityOpen(false);
    setIsLeaveConfirmOpen(true);
  }

  async function handleConfirmLeaveOnlineRoom() {
    if (isLeavingOnlineRoomRef.current) {
      return;
    }

    setIsLeaveConfirmOpen(false);
    setIsUtilityOpen(false);

    if (!session?.sessionToken) {
      navigateToMenu(router);
      return;
    }

    try {
      setIsLeavingOnlineRoom(true);
      isLeavingOnlineRoomRef.current = true;
      setStatusMessage(
        lobbyRoom || !match ? "Leaving lobby..." : "Leaving room...",
      );
      await leaveOnlineRoom(session.sessionToken);
    } catch (error) {
      // Room/lobby may already be gone; still send the player home.
      setStatusMessage(error.message || "Leaving...");
    } finally {
      if (revealTimeoutRef.current) {
        window.clearTimeout(revealTimeoutRef.current);
        revealTimeoutRef.current = null;
      }
      hasVisibleLobbyRef.current = false;
      setIsMatchRevealPending(false);
      setLobbyRoom(null);
      setMatch(null);
      navigateToMenu(router);
    }
  }

  if (!hasExplicitPlayerCount) {
    return null;
  }

  if (!hasSelectedLevel) {
    return (
      <OnlineLevelSelectScreen
        appState={composedAppState}
        maxPlayers={maxPlayers}
        onSelectLevel={(level) => {
          navigateToHref(
            router,
            `/play/online/?players=${maxPlayers}&levelId=${encodeURIComponent(level.id)}&entryFee=${level.entryFee}`,
          );
        }}
        onSwitchPlayers={(nextPlayers) => {
          navigateToHref(router, `/levels/?players=${nextPlayers}`, {
            replace: true,
          });
        }}
        onGoHome={returnToMenu}
      />
    );
  }

  return (
    <>
      {isLeavingOnlineRoom ? (
        <BoardTransitionScreen
          appState={composedAppState}
          title="Returning Home"
          statusMessage={
            statusMessage ||
            (lobbyRoom || !match ? "Leaving lobby..." : "Leaving room...")
          }
        />
      ) : lobbyRoom || !match ? (
        <WaitingLobbyScreen
          appState={composedAppState}
          room={lobbyRoom ?? pendingLobbyRoom}
          countdownMs={lobbyCountdownMs}
          userPlayerId={onlineUserPlayerId}
          isConnecting={!lobbyRoom}
          isTransitionLocked={isMatchRevealPending}
          statusMessage={statusMessage}
          onLeave={handleRequestLeaveOnlineRoom}
          onOpenWallet={undefined}
          onOpenHistory={() => {}}
        />
      ) : (
        <BoardScreen
          appState={composedAppState}
          match={match}
          turnProgress={turnProgress}
          userPlayerId={session?.userId ?? composedAppState.profile.id}
          statusMessage={statusMessage}
          rollingDiceUserId={rollingDiceUserId}
          onSelectToken={handleSelectToken}
          onRollDice={handleRollDice}
          onLeave={handleRequestLeaveOnlineRoom}
          onOpenUtilities={() => setIsUtilityOpen(true)}
          onOpenWallet={undefined}
          onOpenHistory={() => {}}
          onPotIntroComplete={handlePotIntroComplete}
        />
      )}

      <UtilitySheet
        isOpen={isUtilityOpen}
        onClose={() => setIsUtilityOpen(false)}
        onSelectPanel={handleSelectPanel}
        onStartMode={handleModeSelect}
      />

      <ConfirmDialog
        isOpen={isLeaveConfirmOpen}
        title={lobbyRoom || !match ? "Leave Waiting Lobby?" : "Leave Online Room?"}
        message={
          lobbyRoom || !match
            ? "If you leave now, your seat will be removed from the waiting lobby and no coins will be deducted."
            : getLeaveActiveMatchMessage({
                isPrivate: false,
                activeHumanCount: countActiveHumanPlayers(match?.players),
                activePlayerCount: countActivePlayers(match?.players),
              })
        }
        onConfirm={handleConfirmLeaveOnlineRoom}
        onCancel={() => setIsLeaveConfirmOpen(false)}
      />
      <MatchResultDialog
        match={match}
        userPlayerId={onlineUserPlayerId}
        userDisplayName={
          session?.displayName ||
          composedAppState?.profile?.displayName ||
          appState.profile.displayName
        }
        onGoHome={returnToMenu}
        onStartNewGame={startNewOnlineGame}
        newGameLabel="New Game"
      />
    </>
  );
}

export function BoardPageShell({ mode, appState, onlineMaxPlayers }) {
  useSoundUnlock();
  useGlobalButtonClickSound();

  if (mode === "online") {
    return (
      <OnlineBoardPageShell
        appState={appState ?? createPlayRouteState(mode)}
        configuredMaxPlayers={onlineMaxPlayers}
      />
    );
  }

  if (mode === "private-room") {
    return (
      <PrivateRoomPageShell appState={appState ?? createPlayRouteState(mode)} />
    );
  }

  return <LocalBoardPageShell mode={mode} appState={appState} />;
}

function LocalBoardPageShell({ mode, appState }) {
  const router = useRouter();
  const [isUtilityOpen, setIsUtilityOpen] = useState(false);
  const baseState = useMemo(
    () => appState ?? createPlayRouteState(mode),
    [appState, mode],
  );
  const [match, setMatch] = useState(() =>
    initializeInteractiveMatch(baseState.liveMatch, baseState.profile.id),
  );
  const [now, setNow] = useState(() => Date.now());
  const [rollingDiceUserId, setRollingDiceUserId] = useState(null);
  const [isMatchIntroComplete, setIsMatchIntroComplete] = useState(false);

  useEffect(() => {
    setIsMatchIntroComplete(false);
  }, [match?.id]);

  const handlePotIntroComplete = useCallback(() => {
    setIsMatchIntroComplete(true);
    setMatch((currentMatch) => {
      if (!currentMatch || currentMatch.phase === "finished") {
        return currentMatch;
      }

      return {
        ...currentMatch,
        turnEndsAt:
          Date.now() + (currentMatch.turnTimer ?? 30) * 1000,
      };
    });
  }, []);

  useGameplayTransitionSounds(match);
  useTurnWarningSound({
    match,
    now,
    userPlayerId: baseState.profile.id,
  });

  useEffect(() => {
    setMatch(
      initializeInteractiveMatch(baseState.liveMatch, baseState.profile.id),
    );
  }, [baseState]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, TURN_TICK_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!isMatchIntroComplete) {
      return undefined;
    }

    if (match.phase !== "rolling" || match.winnerId) {
      return undefined;
    }

    const activePlayer = match.players[match.currentPlayerIndex];
    if (!activePlayer?.isBot) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setMatch((currentMatch) => {
        if (currentMatch.phase !== "rolling" || currentMatch.winnerId) {
          return currentMatch;
        }

        return rollInteractiveMatch(currentMatch);
      });
    }, TURN_ROLL_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMatchIntroComplete,
    match.phase,
    match.currentPlayerIndex,
    match.players,
    match.winnerId,
  ]);

  useEffect(() => {
    if (!isMatchIntroComplete) {
      return undefined;
    }

    if (match.phase !== "bot-moving" || match.winnerId) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setMatch((currentMatch) => {
        if (currentMatch.phase !== "bot-moving" || currentMatch.winnerId) {
          return currentMatch;
        }

        // A staged hunt already picked the token the rigged dice was meant for.
        const tokenIndex =
          currentMatch.botForcedTokenIndex != null &&
          currentMatch.selectableTokenIndexes.includes(
            currentMatch.botForcedTokenIndex,
          )
            ? currentMatch.botForcedTokenIndex
            : chooseBotToken(
                currentMatch.players,
                currentMatch.currentPlayerIndex,
                currentMatch.selectableTokenIndexes,
                currentMatch.dice ?? 1,
              );

        return applyTokenMove(currentMatch, tokenIndex);
      });
    }, BOT_MOVE_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMatchIntroComplete,
    match.phase,
    match.currentPlayerIndex,
    match.winnerId,
  ]);

  useEffect(() => {
    if (!isMatchIntroComplete) {
      return undefined;
    }

    if (match.phase !== "advancing" || match.winnerId) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setMatch((currentMatch) => {
        if (currentMatch.phase !== "advancing" || currentMatch.winnerId) {
          return currentMatch;
        }

        return startPlayerTurn(
          currentMatch,
          currentMatch.pendingNextPlayerIndex ??
            currentMatch.currentPlayerIndex,
        );
      });
    }, TURN_ADVANCE_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMatchIntroComplete,
    match.phase,
    match.pendingNextPlayerIndex,
    match.winnerId,
  ]);

  useEffect(() => {
    if (!isMatchIntroComplete) {
      return;
    }

    if (
      match.winnerId ||
      (match.phase !== "rolling" && match.phase !== "awaiting-move") ||
      now < match.turnEndsAt
    ) {
      return;
    }

    setMatch((currentMatch) => {
      if (
        currentMatch.winnerId ||
        (currentMatch.phase !== "rolling" &&
          currentMatch.phase !== "awaiting-move") ||
        Date.now() < currentMatch.turnEndsAt
      ) {
        return currentMatch;
      }

      const activePlayer =
        currentMatch.players[currentMatch.currentPlayerIndex];

      if (
        !activePlayer.isBot &&
        currentMatch.phase === "awaiting-move"
      ) {
        const forcedTokenIndex = resolveForcedAutoMoveToken(
          currentMatch.selectableTokenIndexes,
        );

        if (forcedTokenIndex != null) {
          return applyTokenMove(currentMatch, forcedTokenIndex);
        }

        return applyLocalMissedTurn(
          currentMatch,
          currentMatch.currentPlayerIndex,
        );
      }

      return applyLocalMissedTurn(
        currentMatch,
        currentMatch.currentPlayerIndex,
      );
    });
  }, [
    isMatchIntroComplete,
    match.phase,
    match.turnEndsAt,
    match.winnerId,
    now,
  ]);

  function handleSelectToken(tokenIndex) {
    setMatch((currentMatch) => {
      const activePlayer =
        currentMatch.players[currentMatch.currentPlayerIndex];

      if (
        currentMatch.phase !== "awaiting-move" ||
        activePlayer.isBot ||
        !isTokenSelectable(currentMatch.selectableTokenIndexes, tokenIndex)
      ) {
        return currentMatch;
      }

      return applyTokenMove(currentMatch, tokenIndex);
    });
  }

  function handleRollDice() {
    const activePlayer = match.players[match.currentPlayerIndex];

    if (
      !isMatchIntroComplete ||
      match.phase !== "rolling" ||
      match.winnerId ||
      activePlayer.isBot ||
      rollingDiceUserId
    ) {
      return;
    }

    setRollingDiceUserId(activePlayer.id);
    beginDiceRollSound();
    setMatch((currentMatch) => {
      const currentActivePlayer =
        currentMatch.players[currentMatch.currentPlayerIndex];

      if (
        currentMatch.phase !== "rolling" ||
        currentMatch.winnerId ||
        currentActivePlayer.isBot
      ) {
        return currentMatch;
      }

      return rollInteractiveMatch(currentMatch);
    });
    window.setTimeout(() => {
      setRollingDiceUserId(null);
    }, DICE_ROLL_MIN_SPIN_MS);
  }

  const state = useMemo(
    () => ({
      ...baseState,
      liveMatch: match,
    }),
    [baseState, match],
  );
  const turnProgress =
    match.phase === "finished"
      ? 1
      : Math.max(
          0,
          Math.min(1, (match.turnEndsAt - now) / (match.turnTimer * 1000)),
        );

  function handleSelectPanel(panel) {
    navigateToPanel(router, panel, () => setIsUtilityOpen(false));
  }

  function handleModeSelect(modeKey) {
    navigateToMode(router, modeKey, () => setIsUtilityOpen(false));
  }

  return (
    <>
      <BoardScreen
        appState={state}
        match={match}
        turnProgress={turnProgress}
        userPlayerId={state.profile.id}
        rollingDiceUserId={rollingDiceUserId}
        onSelectToken={handleSelectToken}
        onRollDice={handleRollDice}
        onOpenUtilities={() => setIsUtilityOpen(true)}
        onOpenWallet={undefined}
        onOpenHistory={() => {}}
        onPotIntroComplete={handlePotIntroComplete}
      />

      <UtilitySheet
        isOpen={isUtilityOpen}
        onClose={() => setIsUtilityOpen(false)}
        onSelectPanel={handleSelectPanel}
        onStartMode={handleModeSelect}
        hideLocalMatch={mode === "computer"}
      />
    </>
  );
}

export default function LudoShell() {
  return <MenuPageShell appState={cloneMockBootState()} />;
}

// Tournament sessions reuse the board without entering Classic matchmaking.
export { BoardScreen as TournamentGameBoard };

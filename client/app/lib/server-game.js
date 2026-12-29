const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "http://127.0.0.1:8082";
const OPERATOR_PLATFORM_ENABLED = ["1", "true", "enabled", "yes"].includes(
  (process.env.NEXT_PUBLIC_OPERATOR_PLATFORM_ENABLED ?? "").toLowerCase(),
);
const CORS_DEBUG_ENABLED = ["1", "true", "enabled", "yes"].includes(
  (process.env.NEXT_PUBLIC_CORS_DEBUG ?? "false").toLowerCase(),
);

const SESSION_STORAGE_KEY = "ludo.guest-session";
export const OPERATOR_PLATFORM_ACCESS_MESSAGE = "This page is not accessible.";

export function getProviderSdk() {
  return null;
}

export function getLaunchCloseUrl() {
  const stored = readStoredSession();
  return stored?.closeUrl || null;
}

export function exitGame(closeUrl = getLaunchCloseUrl()) {
  if (typeof window === "undefined") {
    return;
  }
  if (!closeUrl) {
    return window.close();
  }
  try {
    (window.top || window).location.href = closeUrl;
  } catch {
    window.location.href = closeUrl;
  }
}

export function isSessionExpiredError(error) {
  const status = error?.details?.status;
  const message = String(error?.message || "").toUpperCase();
  return (
    status === 401 ||
    message.includes("ERR-0011") ||
    message.includes("ERR-0012") ||
    message.includes("ERR-0013") ||
    message.includes("SESSION INVALID") ||
    message.includes("SESSION EXPIRED")
  );
}

const WALLET_TRANSACTION_SIGNS = {
  GUEST_STARTING_BALANCE: 1,
  ADMIN_CREDIT: 1,
  ROOM_RESERVATION: -1,
  ROOM_REFUND: 1,
  MATCH_PAYOUT: 1,
  HOUSE_RAKE: 1,
};

const WALLET_HISTORY_OUTCOMES = {
  GUEST_STARTING_BALANCE: "Credit",
  ADMIN_CREDIT: "Credit",
  ROOM_RESERVATION: "Entry Fee",
  ROOM_REFUND: "Refund",
  MATCH_PAYOUT: "Won",
  HOUSE_RAKE: "Rake",
};

function buildHeaders(sessionToken, hasBody = false) {
  return {
    ...(sessionToken ? { "X-Session-Token": sessionToken } : {}),
    ...(hasBody ? { "Content-Type": "application/json" } : {}),
  };
}

function logFrontendEnv() {
  if (!CORS_DEBUG_ENABLED) {
    return;
  }

  const runtime = typeof window === "undefined" ? "server" : "browser";
  const frontendOrigin =
    typeof window === "undefined" ? "(server-side render)" : window.location.origin;

  console.info("[Ludo env diagnostics]", {
    runtime,
    frontendOrigin,
    apiBaseUrl: API_BASE_URL,
    operatorPlatformEnabled: OPERATOR_PLATFORM_ENABLED,
    nextPublicApiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "(not set)",
    nextPublicCorsDebug: process.env.NEXT_PUBLIC_CORS_DEBUG ?? "(not set)",
  });
}

function logCorsRequest(path, method) {
  if (!CORS_DEBUG_ENABLED || typeof window === "undefined") {
    return;
  }

  console.info("[Ludo CORS diagnostics] request", {
    method,
    path,
    frontendOrigin: window.location.origin,
    apiBaseUrl: API_BASE_URL,
    crossOrigin: new URL(API_BASE_URL, window.location.href).origin !== window.location.origin,
  });
}

function logCorsResponse(path, method, response) {
  if (!CORS_DEBUG_ENABLED || typeof window === "undefined") {
    return;
  }

  console.info("[Ludo CORS diagnostics] response", {
    method,
    path,
    status: response.status,
    ok: response.ok,
    type: response.type,
    url: response.url,
  });
}

function logCorsFailure(path, method, error) {
  if (!CORS_DEBUG_ENABLED || typeof window === "undefined") {
    return;
  }

  console.error("[Ludo CORS diagnostics] request failed", {
    method,
    path,
    frontendOrigin: window.location.origin,
    apiBaseUrl: API_BASE_URL,
    likelyCorsOrNetworkBlock: error instanceof TypeError,
    message: error?.message,
  });
}

logFrontendEnv();

class ApiRequestError extends Error {
  constructor(message, details) {
    super(message);
    this.name = "ApiRequestError";
    this.details = details;
  }
}

export function isInsufficientBalanceError(error) {
  const status = error?.details?.status;
  const message = String(error?.message || "").toLowerCase();
  return (
    status === 402 ||
    message.includes("insufficient wallet balance") ||
    message.includes("insufficient balance")
  );
}

/** Default online entry fee used for client-side pre-join checks. */
export const DEFAULT_ONLINE_ENTRY_FEE = 100;

async function request(path, { method = "GET", sessionToken, body, signal } = {}) {
  logCorsRequest(path, method);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      signal,
      method,
      headers: buildHeaders(sessionToken, Boolean(body)),
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    logCorsResponse(path, method, response);
    return response;
  } catch (error) {
    logCorsFailure(path, method, error);
    throw error;
  }
}

async function requestJson(path, { method = "GET", sessionToken, body, signal } = {}) {
  const response = await request(path, {
    signal,
    method,
    sessionToken,
    body,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    let errorBody = null;

    try {
      errorBody = await response.json();
      message = errorBody.message ?? message;
    } catch {}

    const details = {
      method,
      path,
      status: response.status,
      statusText: response.statusText,
      message,
      error: errorBody,
    };

    if (typeof window !== "undefined") {
      console.warn("[Ludo API error]", details);
    }

    throw new ApiRequestError(message, details);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function readStoredSession() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storeSession(session) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

function formatTransactionAge(createdAt) {
  const timestamp = createdAt ? new Date(createdAt).getTime() : Number.NaN;

  if (!Number.isFinite(timestamp)) {
    return "Just now";
  }

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (elapsedSeconds < 60) {
    return "Just now";
  }

  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} min ago`;
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return `${elapsedHours} hr ago`;
  }

  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) {
    return `${elapsedDays} day${elapsedDays === 1 ? "" : "s"} ago`;
  }

  return formatTransactionDate(createdAt);
}

function formatTransactionDate(createdAt) {
  const timestamp = createdAt ? new Date(createdAt).getTime() : Number.NaN;

  if (!Number.isFinite(timestamp)) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(timestamp));
}

/**
 * Room/match identifiers are stored as `<prefix>_<hex>`; players only ever see
 * the trailing 6 characters so the lobby and wallet history stay comparable.
 */
export function formatRoomIdLabel(rawRoomId) {
  const value = typeof rawRoomId === "string" ? rawRoomId.trim() : "";

  if (!value) {
    return "";
  }

  const separatorIndex = value.indexOf("_");
  const suffix =
    separatorIndex >= 0 ? value.slice(separatorIndex + 1) : value;

  return (suffix || value).slice(-6).toUpperCase();
}

function normalizeWalletTransaction(transaction) {
  const signedAmount =
    transaction.amount * (WALLET_TRANSACTION_SIGNS[transaction.type] ?? 1);

  return {
    id: transaction.id,
    label: transaction.description,
    meta: transaction.referenceId,
    amount: signedAmount,
    absoluteAmount: Math.abs(transaction.amount ?? 0),
    type: transaction.type,
    createdAt: transaction.createdAt,
  };
}

const PLAYER_HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function isWithinPlayerHistoryWindow(createdAt) {
  const timestamp = createdAt ? new Date(createdAt).getTime() : Number.NaN;
  if (!Number.isFinite(timestamp)) {
    return false;
  }

  return Date.now() - timestamp <= PLAYER_HISTORY_WINDOW_MS;
}

const HISTORY_VISIBLE_TYPES = new Set([
  "ROOM_RESERVATION",
  "MATCH_PAYOUT",
  "ROOM_REFUND",
]);

function extractRoundId(transaction) {
  const direct = typeof transaction.roundId === "string" ? transaction.roundId.trim() : "";
  if (direct) {
    return direct;
  }

  const idem = typeof transaction.idempotencyKey === "string" ? transaction.idempotencyKey.trim() : "";
  if (idem.startsWith("match_")) {
    return idem;
  }

  const description = typeof transaction.description === "string" ? transaction.description : "";
  const matchInDesc = description.match(/\b(match_[a-zA-Z0-9_-]+)\b/);
  if (matchInDesc?.[1]) {
    return matchInDesc[1];
  }

  const ref = typeof transaction.referenceId === "string" ? transaction.referenceId.trim() : "";
  if (ref) {
    return ref;
  }

  return typeof transaction.id === "string" ? transaction.id.trim() : "";
}

function normalizeWalletHistoryItem(transaction) {
  const normalizedTransaction = normalizeWalletTransaction(transaction);
  const outcome =
    WALLET_HISTORY_OUTCOMES[normalizedTransaction.type] ?? "Wallet";
  const roomId = normalizedTransaction.meta || null;
  const roundId = extractRoundId(transaction) || roomId || null;
  const endNote = readMatchEndNote(roomId) || readMatchEndNote(roundId);

  return {
    id: normalizedTransaction.id,
    room: roomId,
    roomId,
    roundId,
    roomLabel: formatRoomIdLabel(roomId),
    title: endNote?.title || outcome,
    type: normalizedTransaction.type,
    outcome: endNote?.outcome || outcome,
    reason: endNote?.reason || null,
    delta: normalizedTransaction.amount,
    amount: normalizedTransaction.absoluteAmount,
    when: formatTransactionAge(normalizedTransaction.createdAt),
    date: formatTransactionDate(normalizedTransaction.createdAt),
    createdAt: normalizedTransaction.createdAt,
  };
}

const MATCH_END_NOTES_KEY = "ludo.match-end-notes";

function readMatchEndNotesMap() {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const raw = window.sessionStorage.getItem(MATCH_END_NOTES_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function readMatchEndNote(roomId) {
  if (!roomId) {
    return null;
  }

  const notes = readMatchEndNotesMap();
  const direct = notes[String(roomId)];
  if (direct) {
    return direct;
  }

  const shortLabel = formatRoomIdLabel(roomId);
  if (!shortLabel) {
    return null;
  }

  return (
    Object.values(notes).find(
      (note) =>
        note?.roomLabel === shortLabel ||
        note?.roomCode === shortLabel ||
        formatRoomIdLabel(note?.roomId) === shortLabel,
    ) || null
  );
}

export function rememberMatchEndNote({
  roomId,
  roomCode,
  title,
  outcome,
  reason,
}) {
  if (typeof window === "undefined" || (!roomId && !roomCode)) {
    return;
  }

  const notes = readMatchEndNotesMap();
  const payload = {
    roomId: roomId || null,
    roomCode: roomCode || null,
    roomLabel: formatRoomIdLabel(roomCode || roomId),
    title: title || outcome || null,
    outcome: outcome || null,
    reason: reason || null,
    at: Date.now(),
  };

  if (roomId) {
    notes[String(roomId)] = payload;
  }
  if (roomCode) {
    notes[String(roomCode)] = payload;
  }

  try {
    window.sessionStorage.setItem(MATCH_END_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Ignore quota / private mode failures — history reason is best-effort.
  }
}

export function getMatchEndNoteForRoom(roomId) {
  return readMatchEndNote(roomId);
}

function readOperatorLaunchParams() {
  if (typeof window === "undefined") {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token")?.trim();
  const partnerCode = params.get("partner_code")?.trim();
  const gid = params.get("gid")?.trim();
  const gameCode = params.get("game_code")?.trim();
  const username = params.get("username")?.trim();

  if (!token) {
    return null;
  }

  return {
    token,
    partnerCode: partnerCode || "",
    gid: gid || "",
    gameCode: gameCode || "",
    username: username || "",
    userId: params.get("user_id")?.trim() || null,
    currency: params.get("currency")?.trim() || "INR",
    lang: params.get("lang")?.trim() || "en",
    extsess: params.get("extsess")?.trim() || null,
    closeUrl: params.get("close_url")?.trim() || null,
  };
}

export function isOperatorPlatformEnabled() {
  return OPERATOR_PLATFORM_ENABLED;
}

function normalizeSession(sessionResponse, extra = {}) {
  return {
    userId: sessionResponse.userId,
    sessionToken: sessionResponse.sessionToken,
    displayName: sessionResponse.displayName,
    expiresAt: sessionResponse.expiresAt,
    isOperatorSession: Boolean(sessionResponse.isOperatorSession),
    partnerCode: sessionResponse.partnerCode ?? extra.partnerCode ?? null,
    gid: sessionResponse.gid ?? extra.gid ?? null,
    gameCode: sessionResponse.gameCode ?? extra.gameCode ?? null,
    currency: sessionResponse.currency ?? extra.currency ?? "INR",
    lang: sessionResponse.lang ?? extra.lang ?? "en",
    closeUrl: sessionResponse.closeUrl ?? extra.closeUrl ?? null,
    ...extra,
  };
}

async function bootstrapOperatorSession(launchParams) {
  // Security Rule: never call /api/v1/wallet/* directly from the browser.
  // Forward the launch session params to our game backend only.
  const operatorSession = await requestJson("/api/v1/identity/session/validate", {
    method: "POST",
    body: {
      token: launchParams.token,
      partnerCode: launchParams.partnerCode,
      gid: launchParams.gid,
      gameCode: launchParams.gameCode,
      username: launchParams.username,
      userId: launchParams.userId,
      currency: launchParams.currency,
      lang: launchParams.lang,
      extsess: launchParams.extsess,
      closeUrl: launchParams.closeUrl,
    },
  });

  const normalizedSession = normalizeSession(operatorSession, {
    partnerCode: launchParams.partnerCode,
    gid: launchParams.gid,
    gameCode: launchParams.gameCode,
    currency: launchParams.currency,
    lang: launchParams.lang,
    extsess: launchParams.extsess,
    closeUrl: launchParams.closeUrl,
    operatorId: launchParams.partnerCode,
    playerId: launchParams.userId || operatorSession.userId,
  });

  storeSession(normalizedSession);
  return normalizedSession;
}

async function refreshStoredSession(storedSession) {
  const currentSession = await requestJson("/api/v1/identity/me", {
    sessionToken: storedSession.sessionToken,
  });

  const refreshedSession = normalizeSession(currentSession, {
    partnerCode: storedSession.partnerCode,
    gid: storedSession.gid,
    gameCode: storedSession.gameCode,
    currency: storedSession.currency,
    lang: storedSession.lang,
    extsess: storedSession.extsess,
    closeUrl: storedSession.closeUrl,
    operatorId: storedSession.operatorId,
    playerId: storedSession.playerId,
  });

  storeSession(refreshedSession);
  return refreshedSession;
}

export async function ensureGuestSession(defaultDisplayName) {
  const operatorLaunch = readOperatorLaunchParams();

  if (operatorLaunch) {
    return bootstrapOperatorSession(operatorLaunch);
  }

  const storedSession = readStoredSession();

  if (
    storedSession?.sessionToken &&
    (OPERATOR_PLATFORM_ENABLED || !storedSession.isOperatorSession)
  ) {
    try {
      return await refreshStoredSession(storedSession);
    } catch (error) {
      if (OPERATOR_PLATFORM_ENABLED) {
        throw new Error(
          error.message ||
            "Session has ended. Please re-launch from the operator.",
        );
      }
    }
  }

  if (OPERATOR_PLATFORM_ENABLED) {
    throw new Error(OPERATOR_PLATFORM_ACCESS_MESSAGE);
  }

  const createdSession = await requestJson("/api/v1/identity/guest", {
    method: "POST",
    body: {
      displayName: defaultDisplayName,
    },
  });

  const normalizedSession = normalizeSession(createdSession);

  storeSession(normalizedSession);
  return normalizedSession;
}

export function normalizeWalletResponse(walletResponse) {
  const transactions = walletResponse.transactions.map(normalizeWalletTransaction);

  return {
    currency: walletResponse.currency,
    availableBalance: walletResponse.availableBalance,
    reservedBalance: walletResponse.reservedBalance,
    totalWinnings: transactions
      .filter((transaction) => transaction.type === "MATCH_PAYOUT")
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
    winRate: 0,
    transactions,
    history: walletResponse.transactions
      .map(normalizeWalletHistoryItem)
      .filter(
        (item) =>
          HISTORY_VISIBLE_TYPES.has(item.type) &&
          isWithinPlayerHistoryWindow(item.createdAt),
      ),
  };
}

export function normalizeMatchSnapshot(snapshot) {
  return {
    id: snapshot.matchId,
    roomId: snapshot.roomId,
    roomTitle: snapshot.roomCode,
    entryFee: snapshot.entryFee,
    pot: snapshot.potAmount,
    currentTurn: snapshot.currentTurnDisplayName,
    currentTurnUserId: snapshot.currentTurnUserId,
    currentPlayerIndex: snapshot.currentPlayerIndex,
    dice: snapshot.dice,
    lastRollUserId: snapshot.lastRollUserId,
    lastRollDisplayName: snapshot.lastRollDisplayName,
    lastRollDice: snapshot.lastRollDice,
    mode:
      snapshot.mode === "ONLINE_PUBLIC"
        ? "Online Match"
        : snapshot.mode === "PRIVATE_FRIENDS"
          ? "Private Room"
          : snapshot.mode,
    sequence: snapshot.sequence,
    phase: String(snapshot.phase ?? "rolling")
      .toLowerCase()
      .replaceAll("_", "-"),
    turnDeadlineAt: snapshot.turnDeadlineAt,
    turnTimeoutSeconds: snapshot.turnTimeoutSeconds,
    selectableTokenIndexes: (snapshot.selectableTokenIndexes ?? [])
      .map((index) => Number(index))
      .filter((index) => Number.isInteger(index) && index >= 0),
    winnerId: snapshot.winnerUserId,
    winnerDisplayName: snapshot.winnerDisplayName,
    winnerReason: snapshot.winnerReason ?? null,
    players: snapshot.players.map((player) => {
      const isBot = player.isBot ?? player.bot ?? false;
      const tokens = player.tokens ?? [];
      const isAbandoned =
        player.isAbandoned ??
        player.abandoned ??
        (!isBot &&
          (player.userId?.startsWith("abandoned_") || tokens.length === 0));

      return {
        id: player.userId,
        name: player.displayName,
        color: player.color,
        isBot,
        isAbandoned,
        missedTurns: player.missedTurns ?? player.consecutiveMissedTurns ?? 0,
        tokens,
      };
    }),
    events: snapshot.events.map((event) => ({
      id: event.id,
      actor: event.actor,
      detail: event.detail,
      createdAt: event.createdAt,
    })),
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
  };
}

export async function fetchWalletOverview(sessionToken) {
  return requestJson("/api/v1/wallet", {
    sessionToken,
  });
}

export function subscribeOperatorGatewayLogs(sessionToken, onEvent) {
  if (
    !sessionToken ||
    typeof window === "undefined" ||
    typeof window.EventSource === "undefined"
  ) {
    return () => {};
  }

  const params = new URLSearchParams({ sessionToken });
  const source = new window.EventSource(
    `${API_BASE_URL}/api/v1/operator-gateway/logs?${params.toString()}`,
  );

  console.info("[Ludo operator gateway log] connecting", {
    apiBaseUrl: API_BASE_URL,
  });

  source.onopen = () => {
    console.info("[Ludo operator gateway log] connected");
  };

  source.addEventListener("operator_gateway_connected", (event) => {
    try {
      console.info("[Ludo operator gateway log] connected session", JSON.parse(event.data));
    } catch {
      console.info("[Ludo operator gateway log] connected session");
    }
  });

  source.addEventListener("operator_gateway_log", (event) => {
    try {
      onEvent(JSON.parse(event.data));
    } catch (error) {
      console.error("[Ludo operator gateway log] invalid event", {
        message: error?.message,
        data: event.data,
      });
    }
  });

  source.onerror = () => {
    console.warn("[Ludo operator gateway log] stream interrupted", {
      readyState: source.readyState,
    });
  };

  return () => {
    source.close();
  };
}

export async function fetchGameLevels(players) {
  const query = players === 2 || players === 4 ? `?players=${players}` : "";
  return requestJson(`/api/v1/lobby/levels${query}`);
}

export async function joinOnlineMatch(sessionToken, maxPlayers = 4, levelId = null) {
  return requestJson("/api/v1/lobby/online/join", {
    method: "POST",
    sessionToken,
    body: {
      maxPlayers,
      ...(levelId ? { levelId } : {}),
    },
  });
}

export async function leaveOnlineLobby(sessionToken) {
  return requestJson("/api/v1/lobby/online/leave", {
    method: "POST",
    sessionToken,
  });
}

export async function leaveOnlineRoom(sessionToken) {
  return leaveOnlineLobby(sessionToken);
}

export async function fetchPrivateRoomState(sessionToken) {
  const response = await request("/api/v1/lobby/private/current", {
    sessionToken,
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;

    try {
      const error = await response.json();
      message = error.message ?? message;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

export async function createPrivateRoom(sessionToken, payload) {
  return requestJson("/api/v1/lobby/private/create", {
    method: "POST",
    sessionToken,
    body: payload,
  });
}

export async function joinPrivateRoom(sessionToken, payload) {
  return requestJson("/api/v1/lobby/private/join", {
    method: "POST",
    sessionToken,
    body: payload,
  });
}

export async function transferPrivateRoomHost(sessionToken, targetUserId) {
  return requestJson("/api/v1/lobby/private/host", {
    method: "POST",
    sessionToken,
    body: {
      targetUserId,
    },
  });
}

export async function startPrivateRoom(sessionToken) {
  return requestJson("/api/v1/lobby/private/start", {
    method: "POST",
    sessionToken,
  });
}

export async function leavePrivateRoom(sessionToken) {
  return requestJson("/api/v1/lobby/private/leave", {
    method: "POST",
    sessionToken,
    signal: AbortSignal.timeout(10000),
  });
}

export async function fetchMatchSnapshot(sessionToken, matchId) {
  return requestJson(`/api/v1/matches/${matchId}`, {
    sessionToken,
  });
}

export async function submitMatchMove(sessionToken, matchId, tokenIndex) {
  return requestJson(`/api/v1/matches/${matchId}/moves`, {
    method: "POST",
    sessionToken,
    signal: AbortSignal.timeout(10000),
    body: {
      tokenIndex,
    },
  });
}

export async function rollMatchDice(sessionToken, matchId) {
  return requestJson(`/api/v1/matches/${matchId}/roll`, {
    method: "POST",
    sessionToken,
    signal: AbortSignal.timeout(10000),
  });
}

export function toWebSocketUrl(path) {
  if (path.startsWith("ws://") || path.startsWith("wss://")) {
    return path;
  }

  const baseUrl = API_BASE_URL.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
  return `${baseUrl}${path}`;
}

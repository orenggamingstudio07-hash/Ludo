"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { SettingsCloseIcon } from "@/app/components/settings-modal";

const FILTER_OPTIONS = [
  { id: "all", label: "All" },
  { id: "debits", label: "Debits" },
  { id: "credits", label: "Credits" },
];

const SKELETON_PLACEHOLDER_IDS = ["sk-1", "sk-2", "sk-3", "sk-4"];
const PLAYER_HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function isWithinLastSevenDays(item, nowMs) {
  const rawTimestamp = item?.createdAt ?? item?.date;
  if (!rawTimestamp) {
    return true;
  }

  const parsed = new Date(rawTimestamp).getTime();
  if (!Number.isFinite(parsed)) {
    return true;
  }

  return nowMs - parsed <= PLAYER_HISTORY_WINDOW_MS;
}

function HistoryHeaderIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M3.75 12C3.75 7.44365 7.44365 3.75 12 3.75C16.5563 3.75 20.25 7.44365 20.25 12C20.25 16.5563 16.5563 20.25 12 20.25C8.97 20.25 6.32 18.61 4.89 16.17"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M3.65 8.65V12.15H7.15"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 7.75V12L14.85 13.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TransactionTypeIcon({ kind, ...props }) {
  if (kind === "winning") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path
          d="M6.25 4.25H13.75V8.35C13.75 10.42 12.07 12.1 10 12.1C7.93 12.1 6.25 10.42 6.25 8.35V4.25Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M6.25 5.6H4.35C4.35 7.65 5.1 8.85 6.35 9.15M13.75 5.6H15.65C15.65 7.65 14.9 8.85 13.65 9.15"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M10 12.1V15.5M7.25 15.75H12.75"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === "refund") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path
          d="M5.75 7.5H12.1C14.12 7.5 15.75 9.13 15.75 11.15C15.75 13.17 14.12 14.8 12.1 14.8H8.25"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <path
          d="M8.1 5L5.4 7.5L8.1 10"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === "deposit") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path
          d="M10 4.25V13.25M10 13.25L6.75 10M10 13.25L13.25 10"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 15.75H15.5"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === "withdrawal") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path
          d="M10 13.25V4.25M10 4.25L6.75 7.5M10 4.25L13.25 7.5"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 15.75H15.5"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M6.25 6.25L13.75 13.75M13.75 13.75H8.1M13.75 13.75V8.1"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EmptyWalletIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M14.5 12H20.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="15" cy="12" r="1.25" fill="currentColor" />
    </svg>
  );
}

function CopyIdIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect
        x="7"
        y="7"
        width="9"
        height="9.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M13 7V5.5C13 4.4 12.1 3.5 11 3.5H5.5C4.4 3.5 3.5 4.4 3.5 5.5V11C3.5 12.1 4.4 13 5.5 13H7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CopiedCheckIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M4.5 10.5L8.25 14.25L15.75 6.25"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

async function copyTextToClipboard(value) {
  const text = String(value ?? "").trim();
  if (!text || typeof window === "undefined") {
    return false;
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand("copy");
    textarea.remove();
    return Boolean(copied);
  } catch {
    return false;
  }
}

function classifyTransaction(item, resolvedTitle, resolvedOutcome) {
  const rawType = String(item?.type ?? "").toUpperCase();
  const textSignal = `${rawType} ${resolvedTitle ?? ""} ${resolvedOutcome ?? ""}`.toLowerCase();
  const numericDelta = Number(item?.delta ?? 0);
  const isCredit = Number.isFinite(numericDelta) ? numericDelta >= 0 : true;

  if (
    rawType === "ROOM_RESERVATION" ||
    textSignal.includes("entry") ||
    textSignal.includes("fee") ||
    textSignal.includes("stake")
  ) {
    return {
      kind: "entry-fee",
      title: resolvedTitle && resolvedTitle !== "Entry Fee" ? resolvedTitle : "Entry Fee",
      category: "Entry Fee",
      isCredit: false,
    };
  }

  if (
    rawType === "MATCH_PAYOUT" ||
    textSignal.includes("win") ||
    textSignal.includes("won") ||
    textSignal.includes("payout") ||
    textSignal.includes("prize")
  ) {
    return {
      kind: "winning",
      title:
        resolvedTitle && resolvedTitle.toLowerCase() !== "won"
          ? resolvedTitle
          : "Winning Amount",
      category: "Winning",
      isCredit: true,
    };
  }

  if (rawType === "ROOM_REFUND" || textSignal.includes("refund")) {
    return {
      kind: "refund",
      title: resolvedTitle || "Refund",
      category: "Refund",
      isCredit: true,
    };
  }

  if (
    rawType === "WITHDRAWAL" ||
    rawType === "WITHDRAW" ||
    textSignal.includes("withdraw")
  ) {
    return {
      kind: "withdrawal",
      title: resolvedTitle || "Withdrawal",
      category: "Withdrawal",
      isCredit: false,
    };
  }

  if (
    rawType === "DEPOSIT" ||
    rawType === "ADMIN_CREDIT" ||
    rawType === "GUEST_STARTING_BALANCE" ||
    textSignal.includes("deposit") ||
    textSignal.includes("topup") ||
    textSignal.includes("credit")
  ) {
    return {
      kind: "deposit",
      title:
        resolvedTitle && resolvedTitle.toLowerCase() !== "credit"
          ? resolvedTitle
          : "Deposit",
      category: "Deposit",
      isCredit: true,
    };
  }

  return {
    kind: isCredit ? "deposit" : "entry-fee",
    title: resolvedTitle || (isCredit ? "Credit" : "Debit"),
    category: resolvedOutcome || (isCredit ? "Credit" : "Debit"),
    isCredit,
  };
}

export function HistorySummaryBar({
  totalCount,
  totalDebited,
  totalCredited,
  formatCurrency,
  isLoading = false,
}) {
  return (
    <section
      className={`history-summary-grid ${isLoading ? "history-skeleton" : ""}`.trim()}
      aria-label="Transaction summary"
      aria-busy={isLoading || undefined}
      aria-hidden={isLoading || undefined}
    >
      <div className="history-summary-card">
        <span className="history-summary-label">Total</span>
        <strong className="history-summary-value is-neutral">
          {isLoading ? "00" : totalCount}
        </strong>
      </div>
      <div className="history-summary-card">
        <span className="history-summary-label">Debited</span>
        <strong className="history-summary-value is-debit">
          {isLoading ? "₹0" : formatCurrency(totalDebited)}
        </strong>
      </div>
      <div className="history-summary-card">
        <span className="history-summary-label">Credited</span>
        <strong className="history-summary-value is-credit">
          {isLoading ? "₹0" : formatCurrency(totalCredited)}
        </strong>
      </div>
    </section>
  );
}

export function HistoryFilterChips({ activeFilter, counts, onChangeFilter }) {
  return (
    <div
      className="history-filter-row"
      role="group"
      aria-label="Filter transactions"
    >
      {FILTER_OPTIONS.map((option) => {
        const isActive = activeFilter === option.id;
        const count = counts[option.id] ?? 0;

        return (
          <button
            key={option.id}
            type="button"
            className={`history-filter-chip ${isActive ? "is-active" : ""}`.trim()}
            aria-pressed={isActive}
            onClick={() => onChangeFilter(option.id)}
          >
            <span className="history-filter-chip-label">{option.label}</span>
            <span className="history-filter-chip-count">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

export function HistoryTransactionCard({ entry, formatCurrency }) {
  const [isIdExpanded, setIsIdExpanded] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const copyTimerRef = useRef(null);
  const amountPrefix = entry.isCredit ? "+" : "-";
  const toneClass = entry.isCredit ? "is-credit" : "is-debit";
  const badgeClass =
    entry.kind === "winning"
      ? "is-winning"
      : entry.isCredit
        ? "is-credit"
        : "is-debit";
  const hasLongId = Boolean(entry.roundId && entry.roundId.length > 18);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyId() {
    if (!entry.roundId) {
      return;
    }

    const copied = await copyTextToClipboard(entry.roundId);
    if (!copied) {
      return;
    }

    setIsCopied(true);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setIsCopied(false);
      copyTimerRef.current = null;
    }, 1600);
  }

  return (
    <article className={`history-tx-card ${toneClass}`}>
      <div className="history-tx-main">
        <span className={`history-tx-icon ${badgeClass}`} aria-hidden="true">
          <TransactionTypeIcon kind={entry.kind} />
        </span>

        <div className="history-tx-copy">
          <strong className="history-tx-title">{entry.title}</strong>

          {entry.reason ? (
            <span className="history-tx-reason">{entry.reason}</span>
          ) : null}

          {entry.roundId ? (
            <div className="history-tx-bet-id-row">
              {hasLongId ? (
                <button
                  type="button"
                  className={`history-tx-bet-id is-expandable ${isIdExpanded ? "is-expanded" : ""}`.trim()}
                  aria-expanded={isIdExpanded}
                  onClick={() => setIsIdExpanded((current) => !current)}
                  title={entry.roundId}
                >
                  <span className="history-tx-bet-id-prefix">Bet ID:</span>{" "}
                  <span className="history-tx-bet-id-value">
                    {entry.roundId}
                  </span>
                </button>
              ) : (
                <span className="history-tx-bet-id">
                  <span className="history-tx-bet-id-prefix">Bet ID:</span>{" "}
                  <span className="history-tx-bet-id-value">
                    {entry.roundId}
                  </span>
                </span>
              )}

              <button
                type="button"
                className={`history-tx-copy-button ${isCopied ? "is-copied" : ""}`.trim()}
                onClick={handleCopyId}
                aria-label={isCopied ? "Match ID copied" : "Copy match ID"}
                title={isCopied ? "Copied" : "Copy ID"}
              >
                {isCopied ? <CopiedCheckIcon /> : <CopyIdIcon />}
              </button>
            </div>
          ) : null}

          <time className="history-tx-date">{entry.dateLabel}</time>
        </div>
      </div>

      <div className="history-tx-aside">
        <span className={`history-tx-category ${badgeClass}`}>
          {entry.category}
        </span>
        <strong className={`history-tx-amount ${toneClass}`}>
          {amountPrefix}
          {formatCurrency(entry.absoluteAmount)}
        </strong>
      </div>
    </article>
  );
}

function HistoryLoadingSkeleton() {
  return (
    <div
      className="history-tx-list history-skeleton"
      aria-busy="true"
      aria-hidden="true"
      inert
    >
      {SKELETON_PLACEHOLDER_IDS.map((id) => (
        <article key={id} className="history-tx-card history-tx-card-skeleton">
          <div className="history-tx-main">
            <span className="history-tx-icon history-skeleton-block" />
            <div className="history-tx-copy">
              <strong className="history-tx-title history-skeleton-bar">
                Entry Fee
              </strong>
              <span className="history-tx-bet-id history-skeleton-bar">
                Bet ID: match_00000000
              </span>
              <span className="history-tx-date history-skeleton-bar">
                28 Dec 2026, 10:00 pm
              </span>
            </div>
          </div>
          <div className="history-tx-aside">
            <span className="history-tx-category history-skeleton-pill">
              Entry Fee
            </span>
            <strong className="history-tx-amount history-skeleton-bar">
              -₹100
            </strong>
          </div>
        </article>
      ))}
    </div>
  );
}

function HistoryEmptyState({ activeFilter, hasAnyTransactions, onResetFilter }) {
  const copy =
    activeFilter === "debits"
      ? {
          title: "No debits in last 7 days",
          body: "Match entry fees and withdrawals from the past 7 days will appear here.",
        }
      : activeFilter === "credits"
        ? {
            title: "No credits in last 7 days",
            body: "Match winnings, refunds, and deposits from the past 7 days will appear here.",
          }
        : {
            title: "No recent transactions",
            body: "Transactions from the last 7 days will appear here.",
          };

  return (
    <div className="history-empty-state">
      <span className="history-empty-icon" aria-hidden="true">
        <EmptyWalletIcon />
      </span>
      <strong className="history-empty-title">{copy.title}</strong>
      <p className="history-empty-body">{copy.body}</p>
      {activeFilter !== "all" && hasAnyTransactions ? (
        <button
          type="button"
          className="history-empty-reset"
          onClick={onResetFilter}
        >
          Show All Transactions
        </button>
      ) : null}
    </div>
  );
}

export function HistoryDrawer({
  isOpen,
  history = [],
  isLoading = false,
  onClose,
  formatCurrency,
  formatRoomIdLabel,
  getMatchEndNoteForRoom,
}) {
  const scrimRef = useRef(null);
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const hasOpenedRef = useRef(false);
  const isClosingRef = useRef(false);
  const closeTimerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const [activeFilter, setActiveFilter] = useState("all");
  const [referenceNowMs, setReferenceNowMs] = useState(() => Date.now());

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const normalizedItems = useMemo(() => {
    return (Array.isArray(history) ? history : [])
      .filter((item) => isWithinLastSevenDays(item, referenceNowMs))
      .map((item, index) => {
      const roomLabel =
        item.roomLabel || formatRoomIdLabel?.(item.roomId || item.room) || "";
      const roundId = item.roundId || item.roomId || item.room || roomLabel || "";
      const endNote =
        item.reason || !getMatchEndNoteForRoom
          ? null
          : getMatchEndNoteForRoom(item.roomId || item.room) ||
            (roomLabel ? getMatchEndNoteForRoom(roomLabel) : null);
      const rawTitle = endNote?.title || item.title || item.outcome || "";
      const rawOutcome = endNote?.outcome || item.outcome || "";
      const reason = item.reason || endNote?.reason || null;
      const meta = classifyTransaction(item, rawTitle, rawOutcome);
      const absoluteAmount = Math.abs(
        Number(item.amount ?? item.delta ?? 0) || 0,
      );

      return {
        id: item.id || `tx-${index}`,
        kind: meta.kind,
        title: meta.title,
        category: meta.category,
        isCredit: meta.isCredit,
        reason,
        roundId,
        dateLabel: item.date || item.when || "—",
        absoluteAmount,
      };
    });
  }, [formatRoomIdLabel, getMatchEndNoteForRoom, history, referenceNowMs]);

  const summary = useMemo(() => {
    let totalDebited = 0;
    let totalCredited = 0;
    let debitCount = 0;
    let creditCount = 0;

    for (const entry of normalizedItems) {
      if (entry.isCredit) {
        totalCredited += entry.absoluteAmount;
        creditCount += 1;
      } else {
        totalDebited += entry.absoluteAmount;
        debitCount += 1;
      }
    }

    return {
      totalCount: normalizedItems.length,
      totalDebited,
      totalCredited,
      counts: {
        all: normalizedItems.length,
        debits: debitCount,
        credits: creditCount,
      },
    };
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    if (activeFilter === "debits") {
      return normalizedItems.filter((entry) => !entry.isCredit);
    }
    if (activeFilter === "credits") {
      return normalizedItems.filter((entry) => entry.isCredit);
    }
    return normalizedItems;
  }, [activeFilter, normalizedItems]);

  const finishClose = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    isClosingRef.current = false;
    hasOpenedRef.current = false;
    setActiveFilter("all");

    if (
      previousFocusRef.current &&
      typeof previousFocusRef.current.focus === "function" &&
      document.contains(previousFocusRef.current)
    ) {
      previousFocusRef.current.focus({ preventScroll: true });
    }
    previousFocusRef.current = null;

    onCloseRef.current?.();
  }, []);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) {
      return;
    }

    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    isClosingRef.current = true;

    if (!scroller || !sheet) {
      finishClose();
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    scroller.scrollTo({
      left: 0,
      behavior: prefersReducedMotion ? "instant" : "smooth",
    });

    closeTimerRef.current = window.setTimeout(
      () => {
        if (isClosingRef.current) {
          finishClose();
        }
      },
      prefersReducedMotion ? 40 : 320,
    );
  }, [finishClose]);

  useEffect(() => {
    if (!isOpen) {
      hasOpenedRef.current = false;
      isClosingRef.current = false;
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return undefined;
    }

    const scrim = scrimRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!scrim || !scroller || !sheet) {
      return undefined;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    hasOpenedRef.current = false;
    isClosingRef.current = false;

    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    )?.matches;

    scroller.scrollTo({ left: 0, behavior: "instant" });
    scrim.style.setProperty("--drawer-backdrop", "0");

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      setReferenceNowMs(Date.now());
      raf2 = window.requestAnimationFrame(() => {
        scroller.scrollTo({
          left: sheet.offsetWidth,
          behavior: prefersReducedMotion ? "instant" : "smooth",
        });
        closeButtonRef.current?.focus({ preventScroll: true });
      });
    });

    const supportsScrollTimeline = window.CSS?.supports?.(
      "animation-timeline: scroll()",
    );
    const updateBackdropFromScroll = () => {
      const sheetWidth = sheet.offsetWidth || 1;
      const ratio = Math.max(0, Math.min(1, scroller.scrollLeft / sheetWidth));
      scrim.style.setProperty("--drawer-backdrop", ratio.toFixed(3));
    };

    if (!supportsScrollTimeline) {
      scroller.addEventListener("scroll", updateBackdropFromScroll, {
        passive: true,
      });
    }

    const visibleThreshold = Math.min(
      0.05,
      1 / Math.max(1, scrim.clientWidth || window.innerWidth),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) {
          return;
        }

        if (entry.intersectionRatio >= 0.5) {
          hasOpenedRef.current = true;
        }

        if (
          entry.intersectionRatio < visibleThreshold &&
          (hasOpenedRef.current || isClosingRef.current)
        ) {
          finishClose();
        }
      },
      {
        root: scrim,
        threshold: [visibleThreshold, 0.5, 1],
      },
    );
    observer.observe(sheet);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      observer.disconnect();
      if (!supportsScrollTimeline) {
        scroller.removeEventListener("scroll", updateBackdropFromScroll);
      }
      window.removeEventListener("keydown", handleKeyDown);
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [finishClose, isOpen, requestClose]);

  if (!isOpen) {
    return null;
  }

  const filterStatusLabel = isLoading
    ? "Loading transactions"
    : `${filteredItems.length} ${
        activeFilter === "all" ? "" : `${activeFilter.slice(0, -1)} `
      }transaction${filteredItems.length === 1 ? "" : "s"} shown`;

  return (
    <div
      ref={scrimRef}
      className="history-drawer-scrim is-side-right"
      role="presentation"
      onClick={(event) => {
        if (sheetRef.current && !sheetRef.current.contains(event.target)) {
          requestClose();
        }
      }}
    >
      <div className="history-drawer-backdrop" aria-hidden="true" />

      <div ref={scrollerRef} className="history-drawer-scroller">
        <aside
          ref={sheetRef}
          className="history-drawer-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="history-drawer-fixed-top">
            <header className="history-drawer-header">
              <div className="history-drawer-heading">
                <span className="history-drawer-header-icon" aria-hidden="true">
                  <HistoryHeaderIcon />
                </span>
                <div className="history-drawer-title-group">
                  <h1 id={titleId} className="history-drawer-title">
                    History
                  </h1>
                  <span className="history-drawer-subtitle">Last 7 days</span>
                </div>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                className="history-drawer-close"
                onClick={requestClose}
                aria-label="Close history"
              >
                <SettingsCloseIcon />
              </button>
            </header>

            <HistorySummaryBar
              totalCount={summary.totalCount}
              totalDebited={summary.totalDebited}
              totalCredited={summary.totalCredited}
              formatCurrency={formatCurrency}
              isLoading={isLoading}
            />

            <HistoryFilterChips
              activeFilter={activeFilter}
              counts={summary.counts}
              onChangeFilter={setActiveFilter}
            />
          </div>

          <span className="history-sr-only" role="status" aria-atomic="true">
            {filterStatusLabel}
          </span>

          <div className="history-drawer-scroll-area">
            {isLoading ? (
              <HistoryLoadingSkeleton />
            ) : filteredItems.length ? (
              <div className="history-tx-list">
                {filteredItems.map((entry) => (
                  <HistoryTransactionCard
                    key={entry.id}
                    entry={entry}
                    formatCurrency={formatCurrency}
                  />
                ))}
              </div>
            ) : (
              <HistoryEmptyState
                activeFilter={activeFilter}
                hasAnyTransactions={normalizedItems.length > 0}
                onResetFilter={() => setActiveFilter("all")}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

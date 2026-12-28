"use client";

/* eslint-disable @next/next/no-img-element */

const TIER_PROFILES = [
  { tier: 1, tag: "Classic Table", pips: 1 },
  { tier: 2, tag: "Pro Table", pips: 2 },
  { tier: 3, tag: "Royal Table", pips: 3 },
  { tier: 4, tag: "Elite Table", pips: 4 },
];

const SKELETON_LEVEL_IDS = ["lv-sk-1", "lv-sk-2", "lv-sk-3", "lv-sk-4"];

function resolveLevelTier(level, index) {
  const nameMatch = String(level?.name ?? "").match(/(\d+)/);
  const parsedNumber = nameMatch ? Number(nameMatch[1]) : index + 1;
  const clamped = Math.max(1, Math.min(4, Number.isFinite(parsedNumber) ? parsedNumber : index + 1));
  const profile = TIER_PROFILES[clamped - 1] ?? TIER_PROFILES[0];

  return {
    ...profile,
    badgeNumber: String(Number.isFinite(parsedNumber) ? parsedNumber : index + 1).padStart(2, "0"),
  };
}

function HomeNavIcon(props) {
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
        d="M3.5 10.6L12 3.5L20.5 10.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.75 9.75V19.25C5.75 19.94 6.31 20.5 7 20.5H10V15.25C10 14.7 10.45 14.25 11 14.25H13C13.55 14.25 14 14.7 14 15.25V20.5H17C17.69 20.5 18.25 19.94 18.25 19.25V9.75"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ModeTwoPlayersIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle cx="7.5" cy="6.8" r="2.35" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M3.25 15.25C4.05 13.15 5.6 12.05 7.5 12.05C9.4 12.05 10.95 13.15 11.75 15.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="13.5" cy="7.5" r="1.9" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12.65 12.25C14.4 12.35 15.9 13.25 16.75 15.1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ModeFourPlayersIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle cx="6.6" cy="6.1" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="13.4" cy="6.1" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.35 10.9C4 9.65 5.15 9.05 6.6 9.05C8.05 9.05 9.2 9.65 9.85 10.9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M10.15 10.9C10.8 9.65 11.95 9.05 13.4 9.05C14.85 9.05 16 9.65 16.65 10.9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="6.6" cy="13.3" r="1.55" stroke="currentColor" strokeWidth="1.45" />
      <circle cx="13.4" cy="13.3" r="1.55" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="M3.85 16.95C4.45 15.95 5.4 15.5 6.6 15.5C7.8 15.5 8.75 15.95 9.35 16.95"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M10.65 16.95C11.25 15.95 12.2 15.5 13.4 15.5C14.6 15.5 15.55 15.95 16.15 16.95"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PrizeCrownIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M2.6 12.8L3.75 5.75L7.1 8.4L9 4.25L10.9 8.4L14.25 5.75L15.4 12.8H2.6Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 14.75H14.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ActionChevronIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M3.5 8H11.5M8.4 4.5L12 8L8.4 11.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LevelEntryCoinChip({ formattedAmount }) {
  return (
    <div className="level-entry-coin-chip">
      <span className="level-rupee-medallion" aria-hidden="true">
        <span className="level-rupee-medallion-core">₹</span>
      </span>
      <div className="level-entry-coin-copy">
        <span className="level-entry-coin-label">Entry Fee</span>
        <strong className="level-entry-coin-value">{formattedAmount}</strong>
      </div>
    </div>
  );
}

export function LevelArenaCard({
  level,
  index,
  prizePool,
  formatRupees,
  onJoin,
}) {
  const tierInfo = resolveLevelTier(level, index);

  return (
    <article
      className={`level-arena-card is-tier-${tierInfo.tier}`}
      data-tier={tierInfo.tier}
    >
      <div className="level-arena-top">
        <div className="level-arena-identity">
          <div className="level-tier-crest" aria-hidden="true">
            <span className="level-tier-crest-num">{tierInfo.badgeNumber}</span>
          </div>

          <div className="level-arena-heading-group">
            <h2 className="level-arena-title">{level.name}</h2>
            <div className="level-arena-subrow">
              <span className="level-arena-tier-tag">{tierInfo.tag}</span>
              <span className="level-tier-pips" aria-hidden="true">
                {Array.from({ length: tierInfo.pips }, (_, pipIndex) => (
                  <span key={pipIndex} className="level-tier-pip" />
                ))}
              </span>
            </div>
          </div>
        </div>

        <div className="level-prize-vault">
          <span className="level-prize-vault-label">
            <PrizeCrownIcon className="level-prize-vault-icon" />
            <span>Prize Pool</span>
          </span>
          <strong className="level-prize-vault-value">
            {formatRupees(prizePool)}
          </strong>
        </div>
      </div>

      <div className="level-arena-seam" aria-hidden="true" />

      <footer className="level-arena-footer">
        <LevelEntryCoinChip formattedAmount={formatRupees(level.entryFee)} />

        <button
          type="button"
          className="level-arena-cta"
          onClick={() => onJoin(level)}
          aria-label={`Join ${level.name} for ${formatRupees(level.entryFee)}`}
        >
          <span className="level-arena-cta-text">JOIN NOW</span>
          <span className="level-arena-cta-badge" aria-hidden="true">
            <ActionChevronIcon />
          </span>
        </button>
      </footer>
    </article>
  );
}

function LevelLoadingSkeletonList() {
  return (
    <div
      className="level-arena-skeleton-list"
      aria-busy="true"
      aria-hidden="true"
      inert=""
    >
      {SKELETON_LEVEL_IDS.map((id, index) => (
        <article
          key={id}
          className={`level-arena-card is-tier-${index + 1} is-skeleton`}
        >
          <div className="level-arena-top">
            <div className="level-arena-identity">
              <span className="level-tier-crest level-sk-block" />
              <div className="level-arena-heading-group">
                <span className="level-arena-title level-sk-bar">LEVEL 0</span>
                <span className="level-arena-tier-tag level-sk-bar">
                  Classic Table
                </span>
              </div>
            </div>
            <div className="level-prize-vault">
              <span className="level-prize-vault-label level-sk-bar">
                Prize Pool
              </span>
              <strong className="level-prize-vault-value level-sk-bar">
                ₹180
              </strong>
            </div>
          </div>
          <div className="level-arena-seam" />
          <div className="level-arena-footer">
            <div className="level-entry-coin-chip level-sk-pill">
              <span className="level-entry-coin-value">₹100</span>
            </div>
            <span className="level-arena-cta level-sk-pill">JOIN NOW</span>
          </div>
        </article>
      ))}
    </div>
  );
}

export function LevelSelectionView({
  maxPlayers,
  walletBalanceText,
  walletIcon,
  levels,
  isLoading,
  noticeMessage,
  errorMessage,
  formatRupees,
  onSwitchPlayers,
  onGoHome,
  onJoinLevel,
}) {
  return (
    <main className="viewport-shell">
      <section className="portrait-device level-select-page">
        <header className="level-select-header">
          <div className="level-select-brand">
            <img
              src="/assets/brand.webp"
              alt="Ludo"
              className="level-select-logo"
              width={1536}
              height={1024}
              draggable={false}
            />
          </div>

          <div className="level-select-wallet" aria-label="Wallet balance">
            <span className="level-select-wallet-icon" aria-hidden="true">
              {walletIcon}
            </span>
            <span className="level-select-wallet-value">
              {walletBalanceText}
            </span>
          </div>

          <button
            type="button"
            className="level-select-home-button"
            onClick={onGoHome}
            aria-label="Back to home"
          >
            <HomeNavIcon className="level-select-home-icon" />
          </button>
        </header>

        <div className="level-select-mode-wrap">
          <div
            className="level-select-mode-bar"
            role="tablist"
            aria-label="Player mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={maxPlayers === 2}
              className={`level-select-mode-pill ${maxPlayers === 2 ? "is-active" : ""}`}
              onClick={() => onSwitchPlayers(2)}
            >
              <ModeTwoPlayersIcon className="level-select-mode-icon" />
              <span>2 Player</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={maxPlayers === 4}
              className={`level-select-mode-pill ${maxPlayers === 4 ? "is-active" : ""}`}
              onClick={() => onSwitchPlayers(4)}
            >
              <ModeFourPlayersIcon className="level-select-mode-icon" />
              <span>4 Player</span>
            </button>
          </div>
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
            <LevelLoadingSkeletonList />
          ) : levels.length === 0 ? (
            <div className="level-select-empty">
              No {maxPlayers}-player levels are available right now.
            </div>
          ) : (
            levels.map((level, index) => {
              const prizePool =
                level.prizePool ??
                (maxPlayers === 2 ? level.prizePool2p : level.prizePool4p) ??
                level.entryFee * maxPlayers;

              return (
                <LevelArenaCard
                  key={level.id}
                  level={level}
                  index={index}
                  prizePool={prizePool}
                  formatRupees={formatRupees}
                  onJoin={onJoinLevel}
                />
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}

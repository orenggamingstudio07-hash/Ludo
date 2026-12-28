"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useId, useRef, useState } from "react";

export function SettingsCloseIcon(props) {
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
        d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsChevronIcon(props) {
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
        d="M7.5 4.75L12.75 10L7.5 15.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsCoinIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle
        cx="10"
        cy="10"
        r="8.25"
        fill="#F5C65B"
        fillOpacity="0.2"
        stroke="#F5C65B"
        strokeWidth="1.5"
      />
      <circle
        cx="10"
        cy="10"
        r="5.35"
        fill="#F5C65B"
      />
      <path
        d="M10 6.9L10.88 8.72L12.88 9.01L11.44 10.41L11.78 12.4L10 11.46L8.22 12.4L8.56 10.41L7.12 9.01L9.12 8.72L10 6.9Z"
        fill="#101A35"
      />
    </svg>
  );
}

export function SettingsAvatarIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle
        cx="12"
        cy="8.5"
        r="3.25"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M6.25 18.5C7.45 15.95 9.52 14.75 12 14.75C14.48 14.75 16.55 15.95 17.75 18.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeOpacity="0.55"
      />
    </svg>
  );
}

export function SettingsHistoryIcon(props) {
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

export function SettingsSpeakerIcon({ muted = false, ...props }) {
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
        d="M11.25 5.75L6.85 9.25H4.25C3.7 9.25 3.25 9.7 3.25 10.25V13.75C3.25 14.3 3.7 14.75 4.25 14.75H6.85L11.25 18.25C11.9 18.77 12.75 18.3 12.75 17.47V6.53C12.75 5.7 11.9 5.23 11.25 5.75Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16.25 9.75L20.25 13.75M20.25 9.75L16.25 13.75"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M16 9.35C17.12 10.47 17.12 13.53 16 14.65"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M18.65 6.95C20.78 9.25 20.78 14.75 18.65 17.05"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function SettingsTwoPlayerIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle
        cx="9"
        cy="8.5"
        r="2.85"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3.75 18.25C4.68 15.72 6.62 14.4 9 14.4C11.38 14.4 13.32 15.72 14.25 18.25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle
        cx="16.1"
        cy="9.25"
        r="2.35"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M15.15 14.65C17.28 14.75 19.12 15.88 20.15 18.1"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SettingsFourPlayerIcon(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle cx="8" cy="7.5" r="2.2" stroke="currentColor" strokeWidth="1.65" />
      <circle cx="16" cy="7.5" r="2.2" stroke="currentColor" strokeWidth="1.65" />
      <path
        d="M3.85 13.35C4.62 11.75 6.08 11 8 11C9.92 11 11.38 11.75 12.15 13.35"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M11.85 13.35C12.62 11.75 14.08 11 16 11C17.92 11 19.38 11.75 20.15 13.35"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <circle cx="8" cy="15.85" r="1.95" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="15.85" r="1.95" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M4.45 20.25C5.2 19.02 6.42 18.45 8 18.45C9.58 18.45 10.8 19.02 11.55 20.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12.45 20.25C13.2 19.02 14.42 18.45 16 18.45C17.58 18.45 18.8 19.02 19.55 20.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SettingsExitIcon(props) {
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
        d="M14.25 7.25V5.75C14.25 4.92 13.58 4.25 12.75 4.25H6.25C5.42 4.25 4.75 4.92 4.75 5.75V18.25C4.75 19.08 5.42 19.75 6.25 19.75H12.75C13.58 19.75 14.25 19.08 14.25 18.25V16.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M10 12H19.5M19.5 12L16.75 9.25M19.5 12L16.75 14.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SettingsProfileCard({
  displayName,
  balanceText,
  avatarElement,
  onEditAvatar,
}) {
  return (
    <button
      type="button"
      className="settings-profile-card"
      onClick={onEditAvatar}
      aria-label={`Change profile icon for ${displayName}`}
    >
      <span className="settings-profile-avatar-frame">
        {avatarElement}
      </span>

      <span className="settings-profile-meta">
        <strong className="settings-profile-name">{displayName}</strong>
        <span className="settings-profile-balance">
          <SettingsCoinIcon className="settings-profile-coin-icon" />
          <span className="settings-profile-balance-value">{balanceText}</span>
        </span>
      </span>

      <span className="settings-profile-edit-hint" aria-hidden="true">
        <SettingsChevronIcon />
      </span>
    </button>
  );
}

export function SettingsSection({ label, children, className = "" }) {
  const headingId = useId();

  return (
    <section
      className={`settings-section ${className}`.trim()}
      aria-labelledby={label ? headingId : undefined}
    >
      {label ? (
        <h2 id={headingId} className="settings-section-title">
          {label}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

export function SettingsListItem({
  icon,
  label,
  trailing,
  onClick,
  tone = "default",
}) {
  return (
    <button
      type="button"
      className={`settings-list-item ${tone !== "default" ? `is-${tone}` : ""}`.trim()}
      onClick={onClick}
    >
      <span className="settings-item-leading">
        <span className="settings-item-icon">{icon}</span>
        <span className="settings-item-label">{label}</span>
      </span>
      {trailing ? (
        <span className="settings-item-trailing">{trailing}</span>
      ) : null}
    </button>
  );
}

export function SettingsToggleItem({ icon, label, checked, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`settings-list-item settings-toggle-item ${checked ? "is-checked" : ""}`.trim()}
      onClick={onToggle}
    >
      <span className="settings-item-leading">
        <span className="settings-item-icon">{icon}</span>
        <span className="settings-item-label">{label}</span>
      </span>

      <span className="settings-toggle-trailing" aria-hidden="true">
        <span className={`settings-toggle-state ${checked ? "is-on" : ""}`}>
          {checked ? "ON" : "OFF"}
        </span>
        <span className={`settings-switch-track ${checked ? "is-on" : ""}`}>
          <span className="settings-switch-thumb" />
        </span>
      </span>
    </button>
  );
}

export function SettingsModeCard({
  icon,
  title,
  subtitle,
  isSelected = false,
  onSelect,
}) {
  return (
    <button
      type="button"
      className={`settings-mode-card ${isSelected ? "is-selected" : ""}`.trim()}
      aria-pressed={isSelected}
      onClick={onSelect}
    >
      <span className="settings-mode-card-top">
        <span className="settings-mode-icon">{icon}</span>
        <span className="settings-mode-indicator" aria-hidden="true">
          <SettingsChevronIcon />
        </span>
      </span>
      <span className="settings-mode-copy">
        <strong className="settings-mode-title">{title}</strong>
        {subtitle ? (
          <span className="settings-mode-subtitle">{subtitle}</span>
        ) : null}
      </span>
    </button>
  );
}

export function SettingsModal({
  isOpen,
  side = "right",
  title = "Settings",
  displayName = "Guest Player",
  balanceText = "0",
  activeAvatar,
  avatarElement,
  isSoundOn = true,
  isSubDialogOpen = false,
  initialSelectedMode = null,
  onClose,
  onOpenAvatarPicker,
  onOpenHistory,
  onToggleSound,
  onStartMode,
  onLeave,
  onExitGame,
}) {
  const scrimRef = useRef(null);
  const scrollerRef = useRef(null);
  const sheetRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const hasOpenedRef = useRef(false);
  const isClosingRef = useRef(false);
  const pendingAfterCloseRef = useRef(null);
  const closeTimerRef = useRef(null);
  const isSubDialogOpenRef = useRef(isSubDialogOpen);
  const onCloseRef = useRef(onClose);
  const initialSelectedModeRef = useRef(initialSelectedMode);
  const titleId = useId();
  const [selectedMode, setSelectedMode] = useState(initialSelectedMode);

  useEffect(() => {
    isSubDialogOpenRef.current = isSubDialogOpen;
  }, [isSubDialogOpen]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    initialSelectedModeRef.current = initialSelectedMode;
  }, [initialSelectedMode]);

  const finishClose = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const afterClose = pendingAfterCloseRef.current;
    pendingAfterCloseRef.current = null;
    isClosingRef.current = false;
    hasOpenedRef.current = false;
    setSelectedMode(initialSelectedModeRef.current);

    if (
      previousFocusRef.current &&
      typeof previousFocusRef.current.focus === "function" &&
      document.contains(previousFocusRef.current)
    ) {
      previousFocusRef.current.focus({ preventScroll: true });
    }
    previousFocusRef.current = null;

    onCloseRef.current?.();
    afterClose?.();
  }, []);

  const requestClose = useCallback(
    (afterClose) => {
      if (isClosingRef.current) {
        return;
      }

      const scroller = scrollerRef.current;
      const sheet = sheetRef.current;
      pendingAfterCloseRef.current = afterClose ?? null;
      isClosingRef.current = true;

      if (!scroller || !sheet) {
        finishClose();
        return;
      }

      const closedLeft = side === "left" ? sheet.offsetWidth : 0;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

      scroller.scrollTo({
        left: closedLeft,
        behavior: prefersReducedMotion ? "instant" : "smooth",
      });

      const fallbackDelay = prefersReducedMotion ? 40 : 320;
      closeTimerRef.current = window.setTimeout(() => {
        if (isClosingRef.current) {
          finishClose();
        }
      }, fallbackDelay);
    },
    [finishClose, side],
  );

  useEffect(() => {
    if (!isOpen) {
      hasOpenedRef.current = false;
      isClosingRef.current = false;
      pendingAfterCloseRef.current = null;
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
    pendingAfterCloseRef.current = null;

    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    )?.matches;

    const openLeft = side === "left" ? 0 : sheet.offsetWidth;
    const closedLeft = side === "left" ? sheet.offsetWidth : 0;

    // Start off-screen at the closed snap stop, then slide smoothly into view.
    scroller.scrollTo({ left: closedLeft, behavior: "instant" });
    scrim.style.setProperty("--drawer-backdrop", "0");

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        scroller.scrollTo({
          left: openLeft,
          behavior: prefersReducedMotion ? "instant" : "smooth",
        });
        closeButtonRef.current?.focus({ preventScroll: true });
      });
    });

    // Sync backdrop opacity to swipe/scroll progress for browsers without scroll-driven animations.
    const supportsScrollTimeline = window.CSS?.supports?.(
      "animation-timeline: scroll()",
    );
    const updateBackdropFromScroll = () => {
      const sheetWidth = sheet.offsetWidth || 1;
      const ratio =
        side === "left"
          ? 1 - scroller.scrollLeft / sheetWidth
          : scroller.scrollLeft / sheetWidth;
      const clamped = Math.max(0, Math.min(1, ratio));
      scrim.style.setProperty("--drawer-backdrop", clamped.toFixed(3));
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
      if (event.key === "Escape" && !isSubDialogOpenRef.current) {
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
  }, [finishClose, isOpen, requestClose, side]);

  if (!isOpen) {
    return null;
  }

  function handleSelectMode(modeKey) {
    setSelectedMode(modeKey);
    requestClose(() => {
      onStartMode?.(modeKey);
    });
  }

  return (
    <div
      ref={scrimRef}
      className={`settings-drawer-scrim is-side-${side}`}
      role="presentation"
      onClick={(event) => {
        if (isSubDialogOpenRef.current) {
          return;
        }
        if (sheetRef.current && !sheetRef.current.contains(event.target)) {
          requestClose();
        }
      }}
    >
      <div className="settings-drawer-backdrop" aria-hidden="true" />

      <div ref={scrollerRef} className="settings-drawer-scroller">
        <aside
          ref={sheetRef}
          className="settings-drawer-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <header className="settings-modal-header">
            <h1 id={titleId} className="settings-modal-title">
              {title}
            </h1>
            <button
              ref={closeButtonRef}
              type="button"
              className="settings-modal-close"
              onClick={() => requestClose()}
              aria-label="Close settings"
            >
              <SettingsCloseIcon />
            </button>
          </header>

          <div className="settings-modal-body">
            <SettingsProfileCard
              displayName={displayName}
              balanceText={balanceText}
              avatarElement={avatarElement}
              onEditAvatar={onOpenAvatarPicker}
            />

            <SettingsSection label="Preferences">
              <div className="settings-list-stack">
                <SettingsListItem
                  icon={<SettingsAvatarIcon />}
                  label="Profile Icon"
                  onClick={onOpenAvatarPicker}
                  trailing={
                    <>
                      {activeAvatar?.src ? (
                        <span
                          className="settings-avatar-mini-preview"
                          aria-hidden="true"
                        >
                          <img
                            src={activeAvatar.src}
                            alt=""
                            width={64}
                            height={64}
                            draggable={false}
                          />
                        </span>
                      ) : null}
                      {activeAvatar?.label ? (
                        <span className="settings-premium-badge">
                          {activeAvatar.label}
                        </span>
                      ) : null}
                      <span className="settings-item-chevron" aria-hidden="true">
                        <SettingsChevronIcon />
                      </span>
                    </>
                  }
                />

                <SettingsListItem
                  icon={<SettingsHistoryIcon />}
                  label="History"
                  onClick={() =>
                    requestClose(() => {
                      onOpenHistory?.();
                    })
                  }
                  trailing={
                    <span className="settings-item-chevron" aria-hidden="true">
                      <SettingsChevronIcon />
                    </span>
                  }
                />

                <SettingsToggleItem
                  icon={<SettingsSpeakerIcon muted={!isSoundOn} />}
                  label="Sound"
                  checked={isSoundOn}
                  onToggle={onToggleSound}
                />
              </div>
            </SettingsSection>

            {onStartMode ? (
              <SettingsSection label="Game Modes">
                <div
                  className="settings-mode-grid"
                  role="group"
                  aria-label="Select game mode"
                >
                  <SettingsModeCard
                    icon={<SettingsTwoPlayerIcon />}
                    title="2 Player"
                    subtitle="Head-to-head"
                    isSelected={selectedMode === "online2"}
                    onSelect={() => handleSelectMode("online2")}
                  />
                  <SettingsModeCard
                    icon={<SettingsFourPlayerIcon />}
                    title="4 Player"
                    subtitle="Classic table"
                    isSelected={selectedMode === "online4"}
                    onSelect={() => handleSelectMode("online4")}
                  />
                </div>
              </SettingsSection>
            ) : null}

            {onLeave || onExitGame ? (
              <div className="settings-footer-actions">
                {onLeave ? (
                  <SettingsListItem
                    icon={<SettingsExitIcon />}
                    label="Leave Room"
                    tone="danger"
                    onClick={() =>
                      requestClose(() => {
                        onLeave();
                      })
                    }
                    trailing={
                      <span className="settings-item-chevron" aria-hidden="true">
                        <SettingsChevronIcon />
                      </span>
                    }
                  />
                ) : null}

                {onExitGame ? (
                  <SettingsListItem
                    icon={<SettingsExitIcon />}
                    label="Exit Game"
                    tone="subtle"
                    onClick={() =>
                      requestClose(() => {
                        onExitGame();
                      })
                    }
                    trailing={
                      <span className="settings-item-chevron" aria-hidden="true">
                        <SettingsChevronIcon />
                      </span>
                    }
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}

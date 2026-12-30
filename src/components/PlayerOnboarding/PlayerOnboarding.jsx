import "./PlayerOnboarding.css";
import { roomTitle, roomVideo, roomSetting } from "../../content/external.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
// xAPI tracker context for learning analytics - tracks player interactions
// XAPI_VERBS: constants for xAPI verb types (STARTED, ANSWERED, etc.)
// ECHO_ACTIVITIES: predefined activities for game progression
// XAPI_EXTENSIONS: custom extension fields for game-specific tracking
import { useXAPI, XAPI_VERBS, ECHO_ACTIVITIES, XAPI_EXTENSIONS } from "../../contexts/XAPIProvider.jsx";
// Stats context - provides game statistics and state management
import { useStats } from "../../contexts/StatsProvider.jsx";
// Pre-test statements data (localized true/false statements for knowledge assessment)
import statementsData from "../../pages/CommunityNote/CommunityNoteStatements.json";
import { externalFinal } from "../../content/external.js";
// Utility for resolving asset paths (videos, images, etc.)
import { assetPath } from "../../utils/assetPath";
import { RoomVideo, isEmbedVideoUrl } from "../RoomVideo/RoomVideo.jsx";

/**
 * PlayerOnboarding Component
 * 
 * Complete onboarding flow for new players including:
 * - Player profile form (name, age)
 * - Language selection with flag icons
 * - Intro video playback (supports multi-language videos)
 * - Pre-test quiz (selects required true/false statements)
 * - xAPI tracking of all onboarding interactions
 * - Session initialization for the escape room game
 * 
 * @param {Function} onComplete - Callback fired when onboarding completes with finalizedPlayerData
 * @returns {JSX.Element} Full-screen onboarding overlay with conditional rendering of steps
 */
// Module-level cache — survives component re-mounts but is cleared on page
// refresh or "Start Over" (both trigger a full page reload).
let _cachedName = "";
let _cachedAge = "";

const BUILTIN_VIDEO_LANGS = ["es", "en", "fi", "sr"];

/* A room setting a teacher writes once per language: room.json holds
   {"en": "ECHO", "es": "ECO"}, and a screen needs the one it is showing.
   A plain string is a room that only ever had one. */
const localisedSetting = (value, lang) => {
  if (value == null || value === "") return null;
  if (typeof value === "string") return value;
  if (typeof value === "object") return value[lang] ?? Object.values(value).find(Boolean) ?? null;
  return String(value);
};

/* The languages this room offers, and how to name them.
 *
 * These were four buttons written out by hand, so a room that added a fifth
 * language translated everything into it and then never offered it to a
 * player. The list now comes from the room; the flag is a picture we have for
 * the four the project ships, and a language without one simply shows its
 * name. */
const LANGUAGE_FLAG = { en: "gb", es: "es", fi: "fi", sr: "rs" };

const offeredLanguages = (i18n) => {
  const offered = i18n?.options?.supportedLngs;
  /* i18next appends "cimode", its own debugging pseudo-language. */
  return (Array.isArray(offered) ? offered : []).filter((code) => code && code !== "cimode");
};

/* Its own name for itself — "Deutsch", not "German" — with the code as the
   last resort for anything Intl does not know. */
const languageName = (code) => {
  try {
    const name = new Intl.DisplayNames([code], { type: "language" }).of(code);
    if (name && name.toLowerCase() !== code.toLowerCase()) {
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  } catch {}
  return code.toUpperCase();
};

export const PlayerOnboarding = ({ onComplete }) => {
  // i18n hook - t() for translations, i18n for language configuration and change
  const { i18n, t } = useTranslation();

  // xAPI context - initializeActor creates player profile for tracking, sendStatement logs interactions
  const { initializeActor, sendStatement, isConfigured } = useXAPI();
  // Stats context - startEscapeTimer begins the game countdown timer after onboarding
  const { startEscapeTimer } = useStats();

  // Current step in onboarding flow: "playerForm" → "intro1Video" → "pretest" → "intro2Video" → complete
  const [step, setStep] = useState("playerForm");
  // Form field states for player profile
  const [playerName, setPlayerName] = useState(_cachedName);
  const [playerAge, setPlayerAge] = useState(_cachedAge);
  // Selected language for the game session (affects video selection and text translations)
  const [selectedLanguage, setSelectedLanguage] = useState(
    (i18n.resolvedLanguage || i18n.language || "en").split("-")[0].toLowerCase()
  );
  // Form validation errors - keys are field names (name, age)
  const [errors, setErrors] = useState({});
  // Stores player profile data once form is validated (name, age, language)
  const [playerData, setPlayerData] = useState(null);
  // Array of selected statement IDs from pre-test quiz
  const [selectedStatements, setSelectedStatements] = useState([]);
  // Tracks availability of intro1 and intro2 videos for selected language (async probe results)
  const [videoAvailability, setVideoAvailability] = useState({ intro1: false, intro2: false });
  // Show play button overlay by default so user triggers video playback
  const [needsTapToPlay, setNeedsTapToPlay] = useState(true);
  // Track if intro videos are paused during playback
  const [isPaused, setIsPaused] = useState(false);

  // Translation helper - gets text in selectedLanguage with fallback to global t()
  const tx = (key, options = {}) => t(key, { lng: selectedLanguage, ...options });

  // Restore from checkpoint on mount (user refreshed during pretest or intro2 video)
  useEffect(() => {
    const raw = sessionStorage.getItem("onboarding:checkpoint");
    if (raw) {
      try {
        const cp = JSON.parse(raw);
        _cachedName = cp.name;
        _cachedAge = String(cp.age);
        setPlayerName(cp.name);
        setPlayerAge(String(cp.age));
        setSelectedLanguage(cp.language);
        setPlayerData({ name: cp.name, age: cp.age, language: cp.language });
        setVideoAvailability(cp.videoAvailability);
        i18n.changeLanguage(cp.language);
        setStep(cp.step || "pretest");
      } catch { /* ignore corrupt checkpoint */ }
    }
  }, []);

  /**
   * Validates player form inputs
   * Checks: name is not empty and >= 2 chars, age is between 1-120
   * Sets error messages and returns validation status
   */
  const validateForm = () => {
    const newErrors = {};

    // Validate name - must not be empty and at least 2 characters
    if (!playerName.trim()) {
      newErrors.name = tx("playerOnboarding.nameErrorEmpty");
    } else if (playerName.trim().length < 2) {
      newErrors.name = tx("playerOnboarding.nameErrorShort");
    }

    // Validate age - must be provided and within 1-120 range
    if (!playerAge) {
      newErrors.age = tx("playerOnboarding.ageErrorEmpty");
    } else if (playerAge < 1 || playerAge > 120) {
      newErrors.age = tx("playerOnboarding.ageErrorInvalid");
    }

    // Update error state and return true if no errors
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Pre-test statements in selected language with fallback to English
  // Each statement has: id, text, correct (boolean)
  // Memoized to avoid recomputation on every render
  const statements = useMemo(
    () => { const s = externalFinal() ?? statementsData;
      return s[selectedLanguage] || s.en || Object.values(s)[0] || []; },
    [selectedLanguage]
  );

  /* How many statements the player must tick, and the pre-test insists on
     exactly this many. Counted from the statements this room actually has — a
     content bundle can carry a different set — rather than from the built-in
     Spanish list, which a bundled room does not use. */
  const requiredSelections = useMemo(() => {
    const totalCorrect = statements.filter((statement) => statement.correct).length;
    return totalCorrect > 0 ? totalCorrect : 2;
  }, [statements]);

  // Pre-test quiz translations with selectedLanguage
  const moderatorFormTitle = t("playerOnboarding.moderatorFormTitle");
  // Description shows required statement count (e.g., "Select 3 correct statements")
  const moderatorFormDescription = t("playerOnboarding.moderatorFormDescription", {
    lng: selectedLanguage,
    count: requiredSelections,
  });
  // Submit button text for pre-test form
  const moderatorFormSubmit = t("playerOnboarding.moderatorFormSubmit", { lng: selectedLanguage });
  // App name for header (ECHO, L'Échos, etc. depending on language)
  /* The room's own name for its network, falling back to the dictionary's.
     The editor offers "Social network name" and nothing read it: a room could
     call itself anything and the screens still said ECHO. */
  const appName = localisedSetting(
    roomSetting("branding.appName", null),
    selectedLanguage,
  ) ?? t("header.appName", { lng: selectedLanguage });

  useEffect(() => {
    const title = roomTitle(selectedLanguage);
    if (title) document.title = title;
  }, [selectedLanguage]);

  /**
   * Builds absolute path to intro video file
   * @param {number} introNumber - which intro (1 or 2)
   * @param {string} language - language code (en, es, fi, sr)
   * @returns {string} Full asset path to video file
   */
  // A content bundle gives each intro a URL per language; otherwise the file
  // shipped with the build is used.
  const getVideoPath = (introNumber, language) => {
    const fallbackLang = BUILTIN_VIDEO_LANGS.includes(language) ? language : "en";
    return roomVideo(`intro${introNumber}`, language, assetPath(`/assets/intro${introNumber}_${fallbackLang}.mp4`));
  };

  /**
   * Asynchronously probes if a video file exists and is loadable
   * Creates temporary <video> element to load metadata with 2.5s timeout
   * Resolves to true if metadata loads, false on error or timeout
   * @param {string} path - Full URL to video file
   * @returns {Promise<boolean>} True if video is accessible, false otherwise
   */
  const checkVideoExists = async (path) => {
    if (isEmbedVideoUrl(path)) return true;
    // Check DOM availability (SSR safety)
    const canUseDom = typeof window !== "undefined" && typeof document !== "undefined";
    if (!canUseDom) return false;

    return new Promise((resolve) => {
      // Create temporary video element for metadata probing
      const probeVideo = document.createElement("video");
      let finished = false;

      // Cleanup and resolution helper - ensures only one result returned
      const finish = (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        probeVideo.removeAttribute("src");
        probeVideo.load();
        resolve(result);
      };

      // 5 second timeout — assume video exists if metadata is slow to load
      // (onError on the actual <video> element will catch truly missing files)
      const timeoutId = window.setTimeout(() => finish(true), 5000);

      // Metadata loaded successfully = video exists and is accessible
      probeVideo.preload = "metadata";
      probeVideo.onloadedmetadata = () => finish(true);
      // Any load error = video unavailable
      probeVideo.onerror = () => finish(false);
      probeVideo.src = path;
    });
  };

  // Save checkpoint so onboarding progress survives a page refresh
  const saveCheckpoint = (data, availability, savedStep = "pretest") => {
    sessionStorage.setItem("onboarding:checkpoint", JSON.stringify({
      name: data.name,
      age: data.age,
      language: data.language,
      videoAvailability: availability,
      step: savedStep,
    }));
  };

  /**
   * Marks onboarding as complete and initializes game session
   * Stores player data, starts escape room timer, notifies app
   * @param {Object} data - Player profile data {name, age, language}
   */
  const completeOnboarding = (data) => {
    // Checkpoint no longer needed — onboarding is done
    sessionStorage.removeItem("onboarding:checkpoint");
    // Clear social login session for fresh game session
    sessionStorage.removeItem("socialLoginDone");

    // Create final player data object with onboarding completion flag
    const finalizedPlayerData = {
      ...data,
      onboardingCompleted: true,
    };

    // Store player data in session for game access
    sessionStorage.setItem("playerData", JSON.stringify(finalizedPlayerData));

    // Dispatch global event to notify other components onboarding is done
    window.dispatchEvent(new Event("onboardingComplete"));

    // Start the escape room countdown timer (player only has limited time)
    startEscapeTimer();

    // Call parent component callback with finalized player data
    onComplete(finalizedPlayerData);
  };

  /**
   * Toggle selection of pre-test statement
   * Allows deselecting, adds when under limit, prevents adding beyond required count
   * @param {string|number} id - Statement ID to toggle
   */
  const handleStatementClick = (id) => {
    setSelectedStatements((prev) => {
      // If already selected, remove it (toggle off)
      if (prev.includes(id)) {
        return prev.filter((statementId) => statementId !== id);
      }
      // If not at limit, add new selection
      if (prev.length < requiredSelections) {
        return [...prev, id];
      }
      // At limit - ignore attempts to add more
      return prev;
    });
  };

  /**
   * Handles pre-test quiz submission
   * Sends xAPI ANSWERED statement with correct/incorrect counts
   * Stores answers to session storage for later reference
   * Advances to intro2Video if available, otherwise completes onboarding
   */
  const handlePretestSubmit = () => {
    // Get full details of selected statements (map IDs to statement objects)
    const selectedDetails = statements
      .filter((statement) => selectedStatements.includes(statement.id))
      .map((statement) => ({
        id: statement.id,
        text: statement.text,
        correct: Boolean(statement.correct),
      }));

    // Count correct and incorrect selections for xAPI tracking
    const correctTrueCount = selectedDetails.filter((s) => s.correct).length;
    const correctFalseCount = selectedDetails.length - correctTrueCount;

    // Format response text with all selected statements (pipe-separated)
    const responseText = selectedDetails.map((s) => `${s.id}: ${s.text}`).join(" | ");

    // Send xAPI ANSWERED statement with detailed analytics
    sendStatement(
      XAPI_VERBS.ANSWERED,
      {
        id: `${ECHO_ACTIVITIES.INTRO.id}/pre-test`,
        definition: {
          name: { en: "Onboarding Pre-Test" },
          type: "http://adlnet.gov/expapi/activities/assessment",
          interactionType: "choice",
        },
      },
      {
        response: responseText,
        completion: true,
        // Custom extensions with answer details and correctness counts
        extensions: {
          "https://endgameproject.github.io/xapi/ext/onboardingPretestSelections": selectedDetails.map(
            (s) => ({
              id: s.id,
              text: s.text,
              correct: s.correct,
            })
          ),
          "https://endgameproject.github.io/xapi/ext/onboardingPretestCorrectTrueCount": correctTrueCount,
          "https://endgameproject.github.io/xapi/ext/onboardingPretestCorrectFalseCount": correctFalseCount,
        },
      },
      {
        contextActivities: {
          parent: [ECHO_ACTIVITIES.INTRO],
          grouping: [ECHO_ACTIVITIES.GAME],
        },
      }
    );

    // Store pre-test answers in session for game referencing
    sessionStorage.setItem(
      "onboardingCommunityNoteAnswers",
      JSON.stringify({
        language: selectedLanguage,
        selectedStatementIds: selectedStatements,
        selectedStatements: selectedDetails.map(({ id, text }) => ({ id, text })),
        submittedAt: new Date().toISOString(),
      })
    );

    // If intro2 video available, show it before completing
    if (videoAvailability.intro2) {
      saveCheckpoint(playerData, videoAvailability, "intro2Video");
      setStep("intro2Video");
      return;
    }

    // Otherwise complete onboarding immediately
    completeOnboarding(playerData);
  };

  /**
   * Handles player form submission (name, age, language)
   * Validates form, initializes xAPI actor, starts game, checks video availability
   * Advances to intro1Video if available, otherwise jumps to pretest
   */
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate name and age inputs
    if (validateForm()) {
      // Build player profile object from form inputs
      const nextPlayerData = {
        name: playerName.trim(),
        age: parseInt(playerAge),
        language: selectedLanguage,
      };

      // Save player data for use in later steps
      setPlayerData(nextPlayerData);

      // Switch app language ASAP to show UI in selected language
      i18n.changeLanguage(selectedLanguage);

      // Initialize xAPI actor (creates player profile for analytics)
      const initializedActor = initializeActor(nextPlayerData);

      // Send STARTED statement for game - only once per session
      if (!sessionStorage.getItem("echo:gameStarted")) {
        sessionStorage.setItem("echo:gameStarted", "1");
        sendStatement(
          XAPI_VERBS.STARTED,
          ECHO_ACTIVITIES.GAME,
          null,
          {
            contextActivities: {
              parent: [ECHO_ACTIVITIES.INTRO],
              grouping: [ECHO_ACTIVITIES.GAME],
            },
            // Include player age and language in game start tracking
            extensions: {
              [XAPI_EXTENSIONS.PLAYER_AGE]: parseInt(nextPlayerData.age, 10),
              [XAPI_EXTENSIONS.LANG]: nextPlayerData.language,
            },
          },
          initializedActor
        );
      }

      // Check availability of intro1 and intro2 videos in parallel
      const intro1Path = getVideoPath(1, selectedLanguage);
      const intro2Path = getVideoPath(2, selectedLanguage);
      const [hasIntro1, hasIntro2] = await Promise.all([
        checkVideoExists(intro1Path),
        checkVideoExists(intro2Path),
      ]);

      // Store availability status for conditional rendering
      const nextAvailability = { intro1: hasIntro1, intro2: hasIntro2 };
      setVideoAvailability(nextAvailability);
      setSelectedStatements([]);

      // Route to first available step: intro1 video -> pretest -> pretest (or exit)
      if (nextAvailability.intro1) {
        setStep("intro1Video");
      } else {
        // No intro1 video — go directly to pretest, save checkpoint
        saveCheckpoint(nextPlayerData, nextAvailability);
        setStep("pretest");
      }
    }
  };

  // Resolve full paths to intro videos
  const intro1Path = getVideoPath(1, selectedLanguage);
  const intro2Path = getVideoPath(2, selectedLanguage);

  // Refs for programmatic video playback (avoids muted autoplay restriction)
  const intro1VideoRef = useRef(null);
  const intro2VideoRef = useRef(null);

  // Conditional rendering checks - only show video if step AND video is available
  const isIntro1VideoStep = step === "intro1Video" && videoAvailability.intro1;
  const isIntro2VideoStep = step === "intro2Video" && videoAvailability.intro2;

  // Secret sequence listener: type "skip" to skip intro videos
  const skipSequenceRef = useRef("");
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isIntro1VideoStep || isIntro2VideoStep) {
        if (e.key && e.key.length === 1) {
          const nextSeq = (skipSequenceRef.current + e.key.toLowerCase()).slice(-4);
          skipSequenceRef.current = nextSeq;
          if (nextSeq === "skip") {
            if (isIntro1VideoStep) {
              saveCheckpoint(playerData, videoAvailability);
              setStep("pretest");
            } else if (isIntro2VideoStep) {
              completeOnboarding(playerData);
            }
          }
        }
      } else {
        skipSequenceRef.current = "";
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isIntro1VideoStep, isIntro2VideoStep, playerData, videoAvailability]);

  // Ensure play button overlay is shown when intro video steps are active (no autoplay)
  useEffect(() => {
    if (isIntro1VideoStep && intro1VideoRef.current) {
      setNeedsTapToPlay(true);
      setIsPaused(false);
      intro1VideoRef.current.load(); // Force load to trigger onLoadedData and show preview
    }
  }, [isIntro1VideoStep]);

  useEffect(() => {
    if (isIntro2VideoStep && intro2VideoRef.current) {
      setNeedsTapToPlay(true);
      setIsPaused(false);
      intro2VideoRef.current.load(); // Force load to trigger onLoadedData and show preview
    }
  }, [isIntro2VideoStep]);

  // Manage body class for video fullscreen to handle stacking context / z-index on mobile
  useEffect(() => {
    const isVideoActive = isIntro1VideoStep || isIntro2VideoStep;
    if (isVideoActive) {
      document.body.classList.add("video-fullscreen-active");
    } else {
      document.body.classList.remove("video-fullscreen-active");
    }
    return () => {
      document.body.classList.remove("video-fullscreen-active");
    };
  }, [isIntro1VideoStep, isIntro2VideoStep]);

  // Click/tap handler to toggle play/pause on the Intro 1 video
  const handleIntro1Click = () => {
    if (needsTapToPlay) return;
    if (intro1VideoRef.current) {
      if (intro1VideoRef.current.paused) {
        intro1VideoRef.current.play().catch(() => { });
        setIsPaused(false);
      } else {
        intro1VideoRef.current.pause();
        setIsPaused(true);
      }
    }
  };

  // Click/tap handler to toggle play/pause on the Intro 2 video
  const handleIntro2Click = () => {
    if (needsTapToPlay) return;
    if (intro2VideoRef.current) {
      if (intro2VideoRef.current.paused) {
        intro2VideoRef.current.play().catch(() => { });
        setIsPaused(false);
      } else {
        intro2VideoRef.current.pause();
        setIsPaused(true);
      }
    }
  };

  // Intro 1 video - plays first introduction video, advances to pretest when ends or errors
  if (isIntro1VideoStep) {
    return (
      <div
        className="onboarding-overlay onboarding-overlay-video"
        onClick={handleIntro1Click}
        style={{ cursor: "pointer" }}
      >
        <div className="phone-rotate-prompt">
          <div className="phone-icon-wrapper">
            <div className="phone-body-icon"></div>
          </div>
          <span className="phone-rotate-text">{tx("playerOnboarding.rotatePhoneMessage", "Rotate your phone")}</span>
        </div>
        {/* Full-screen video player for intro sequence */}
        <RoomVideo
          ref={intro1VideoRef}
          className="onboarding-video-fullscreen"
          src={intro1Path}
          preload="auto"
          playsInline
          controls={false}
          webkit-playsinline="true"
          onLoadedData={(e) => { e.target.currentTime = 1.0; }}
          onEnded={() => {
            setIsPaused(false);
            saveCheckpoint(playerData, videoAvailability);
            setStep("pretest");
          }}
          onError={() => {
            setIsPaused(false);
            saveCheckpoint(playerData, videoAvailability);
            setStep("pretest");
          }}
        />
        {(needsTapToPlay || isPaused) && (
          <button
            className="onboarding-tap-to-play"
            onClick={(e) => {
              e.stopPropagation();
              if (needsTapToPlay) {
                setNeedsTapToPlay(false);
                if (intro1VideoRef.current) {
                  intro1VideoRef.current.currentTime = 0;
                  intro1VideoRef.current.play().catch(() => { });
                }
              } else if (isPaused) {
                setIsPaused(false);
                if (intro1VideoRef.current) {
                  intro1VideoRef.current.play().catch(() => { });
                }
              }
            }}
          >
            ▶
          </button>
        )}
      </div>
    );
  }

  // Intro 2 video - plays second introduction video, completes onboarding when ends or errors
  if (isIntro2VideoStep) {
    return (
      <div
        className="onboarding-overlay onboarding-overlay-video"
        onClick={handleIntro2Click}
        style={{ cursor: "pointer" }}
      >
        <div className="phone-rotate-prompt">
          <div className="phone-icon-wrapper">
            <div className="phone-body-icon"></div>
          </div>
          <span className="phone-rotate-text">{tx("playerOnboarding.rotatePhoneMessage", "Rotate your phone")}</span>
        </div>
        {/* Full-screen video player for second intro sequence */}
        <RoomVideo
          ref={intro2VideoRef}
          className="onboarding-video-fullscreen"
          src={intro2Path}
          preload="auto"
          playsInline
          controls={false}
          webkit-playsinline="true"
          onLoadedData={(e) => { e.target.currentTime = 1.0; }}
          onEnded={() => {
            setIsPaused(false);
            completeOnboarding(playerData);
          }}
          onError={() => {
            setIsPaused(false);
            completeOnboarding(playerData);
          }}
        />
        {(needsTapToPlay || isPaused) && (
          <button
            className="onboarding-tap-to-play"
            onClick={(e) => {
              e.stopPropagation();
              if (needsTapToPlay) {
                setNeedsTapToPlay(false);
                if (intro2VideoRef.current) {
                  intro2VideoRef.current.currentTime = 0;
                  intro2VideoRef.current.play().catch(() => { });
                }
              } else if (isPaused) {
                setIsPaused(false);
                if (intro2VideoRef.current) {
                  intro2VideoRef.current.play().catch(() => { });
                }
              }
            }}
          >
            ▶
          </button>
        )}
      </div>
    );
  }

  // Main onboarding form view with conditional rendering
  return (
    <div className="onboarding-overlay">
      {/* Container with dynamic width - wider for pretest with many statements */}
      <div className={`onboarding-container ${step === "pretest" ? "onboarding-container--wide" : ""}`}>
        {/* Player form step - name, age, language selection */}
        {step === "playerForm" && (
          <>
            {/* Header with app name and subtitle */}
            <div className="onboarding-header">
              <h1 className="onboarding-title">{appName}</h1>
              <p className="onboarding-subtitle">{tx("playerOnboarding.subtitle")}</p>
            </div>

            {/* Profile form - collects player name, age, language */}
            <form className="onboarding-form" onSubmit={handleSubmit}>
              {/* Name input field */}
              <div className="onboarding-field">
                <label htmlFor="playerName" className="onboarding-label">
                  {tx("playerOnboarding.nameLabel")}
                </label>
                <input
                  id="playerName"
                  type="text"
                  // Apply error styling if name validation failed
                  className={`onboarding-input ${errors.name ? "error" : ""}`}
                  value={playerName}
                  onChange={(e) => { _cachedName = e.target.value; setPlayerName(e.target.value); }}
                  placeholder={tx("playerOnboarding.namePlaceholder")}
                  maxLength={30}
                  autoComplete="off"
                />
                {/* Show validation error message if errors exist */}
                {errors.name && <span className="onboarding-error">{errors.name}</span>}
              </div>

              {/* Age input field */}
              <div className="onboarding-field">
                <label htmlFor="playerAge" className="onboarding-label">
                  {tx("playerOnboarding.ageLabel")}
                </label>
                <input
                  id="playerAge"
                  type="number"
                  // Apply error styling if age validation failed
                  className={`onboarding-input ${errors.age ? "error" : ""}`}
                  value={playerAge}
                  onChange={(e) => { _cachedAge = e.target.value; setPlayerAge(e.target.value); }}
                  placeholder={tx("playerOnboarding.agePlaceholder")}
                  min="1"
                  max="120"
                  autoComplete="off"
                />
                {/* Show validation error message if errors exist */}
                {errors.age && <span className="onboarding-error">{errors.age}</span>}
              </div>
              {/* Language selection grid - shown only if languages configured */}
              {offeredLanguages(i18n).length > 0 && (
                <div className="onboarding-field">
                  <label className="onboarding-label">{tx("playerOnboarding.languageLabel")}</label>
                  {/* Grid of language options with country flags */}
                  <div className="language-grid">
                    {offeredLanguages(i18n).map((code) => (
                      <button
                        key={code}
                        type="button"
                        // Highlight selected language
                        className={`language-option ${selectedLanguage === code ? "selected" : ""}`}
                        onClick={() => {
                          setSelectedLanguage(code);
                          localStorage.setItem("echo:playerLanguage", code);
                        }}
                      >
                        {LANGUAGE_FLAG[code] && (
                          <img
                            src={assetPath(`/assets/flags/${LANGUAGE_FLAG[code]}.png`)}
                            alt={code.toUpperCase()}
                            className="language-flag"
                          />
                        )}
                        <span className="language-name">{languageName(code)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* What leaves the browser, said before anything does — and only
                  when something actually does: with no analytics server
                  configured the room reports nothing, and a notice promising
                  otherwise would be its own kind of wrong. */}
              {isConfigured && (
                <p className="onboarding-privacy">{tx("playerOnboarding.privacyNote")}</p>
              )}

              {/* Submit button to proceed to next step */}
              <button type="submit" className="onboarding-submit">
                {tx("playerOnboarding.submitButton")}
              </button>
            </form>
          </>
        )}

        {/* Pre-test quiz step - player selects required number of correct statements */}
        {step === "pretest" && (
          <div className="onboarding-step-content">
            {/* Quiz title and instructions */}
            <h2 className="onboarding-step-title">{moderatorFormTitle}</h2>
            <p className="onboarding-subtitle">{moderatorFormDescription}</p>

            {/* Progress counter showing selected/required statements */}
            <div className="onboarding-counter">
              {selectedStatements.length}/{requiredSelections} {tx("playerOnboarding.pretestCounter")}
            </div>

            {/* List of true/false statements to select from */}
            <div className="onboarding-statements-list">
              {statements.map((statement) => {
                // Check if this statement is currently selected
                const isSelected = selectedStatements.includes(statement.id);
                return (
                  <button
                    key={statement.id}
                    type="button"
                    // Highlight button when selected
                    className={`onboarding-statement ${isSelected ? "selected" : ""}`}
                    onClick={() => handleStatementClick(statement.id)}
                  >
                    {/* Checkmark appears when statement is selected */}
                    <span className="onboarding-statement-check">{isSelected ? "✓" : ""}</span>
                    <span>{statement.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Submit button - only enabled when required number selected */}
            <button
              type="button"
              className="onboarding-submit"
              onClick={handlePretestSubmit}
              // Disable until exactly required number of statements are selected
              disabled={selectedStatements.length !== requiredSelections}
            >
              {moderatorFormSubmit}
            </button>
          </div>
        )}

      </div>
    </div>
  );
};

import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import ReactPlayer from "react-player";

const Player = typeof ReactPlayer === "function" ? ReactPlayer : ReactPlayer?.default;

const YOUTUBE_URL_RE =
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))((\w|-){11})|youtube\.com\/playlist\?list=|youtube\.com\/user\//i;
const VIMEO_URL_RE = /vimeo\.com\/(?!progressive_redirect).+/i;
const DIRECT_MEDIA_EXT_RE = /\.(mp4|og[gv]|webm|mov|m4v|m3u8)(#t=[,\d+]+)?($|\?)/i;

/**
 * Returns true when url points to a YouTube or Vimeo page that needs react-player
 * rather than a plain HTML <video> element.
 */
export function isEmbedVideoUrl(url) {
  if (typeof url !== "string" || !url) return false;
  /* A file the browser can open itself stays with <video>: that is every video
     the room carries, so an exported room keeps working with no internet. */
  if (DIRECT_MEDIA_EXT_RE.test(url)) return false;
  if (YOUTUBE_URL_RE.test(url) || VIMEO_URL_RE.test(url)) return true;
  /* Anything else the player recognises -- Dailymotion and the rest -- is a
     hosted page, which needs the embed too. Without this it would fall through
     to <video> and show the player nothing at all. */
  return Boolean(Player?.canPlay?.(url));
}

/* The eleven-character video id, out of any of the shapes YouTube hands a
   teacher who presses Share, Embed, or copies the address bar. */
const YT_ID_RE =
  /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))((?:\w|-){11})/i;

/**
 * YouTube's ordinary host sets advertising cookies and reports the viewer to
 * Google as soon as the player loads, before anyone has pressed anything. The
 * viewers here are school pupils, often minors, so the video is served from the
 * privacy-enhanced host instead: the same video, but nothing is written until
 * it is actually played.
 *
 * That host only serves /embed/, so the id is lifted out and a fresh address
 * built -- handing it a "watch?v=" or "youtu.be" link verbatim would 404.
 * Anything with no plain video id (a playlist, a channel), Vimeo, and files the
 * room carries are all left exactly as they were.
 *
 * Passing the player `config.youtube.embedOptions.host` looks like it should do
 * this and does not: react-player 2.12 still builds the iframe on www.youtube.com.
 * Only the address decides, which is why this rewrites it.
 */
export function privacyFriendlyVideoUrl(url) {
  if (typeof url !== "string" || !url) return url;
  if (/youtube-nocookie\.com/i.test(url)) return url;
  const id = url.match(YT_ID_RE);
  if (!id) return url;
  /* Keep a start time the teacher chose, when it is plain seconds. */
  const at = url.match(/[?&](?:t|start)=(\d+)s?(?:&|$)/i);
  return `https://www.youtube-nocookie.com/embed/${id[1]}${at ? `?start=${at[1]}` : ""}`;
}

// How long to wait for a YouTube or Vimeo video to start before letting the player tap it directly
const START_TIMEOUT_MS = 3000;

const EmbedVideo = forwardRef(function EmbedVideo(
  { src, className, style, width, controls, playsInline, onPlay, onEnded, onError, onContextMenu },
  ref
) {
  const playerRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  // Some phones only start an embedded video when the player taps the video itself.
  // Taps normally go to the room's own play/pause overlay, so they are let through
  // to the video only while it was asked to play and has not started.
  const [tapThrough, setTapThrough] = useState(false);
  const startTimerRef = useRef(null);

  const stopWaitingForStart = () => {
    clearTimeout(startTimerRef.current);
    startTimerRef.current = null;
    setTapThrough(false);
  };

  useEffect(() => {
    playingRef.current = false;
    setPlaying(false);
    setTapThrough(false);
    return () => clearTimeout(startTimerRef.current);
  }, [src]);

  useImperativeHandle(
    ref,
    () => ({
      get paused() {
        return !playingRef.current;
      },
      get currentTime() {
        try {
          return playerRef.current?.getCurrentTime?.() ?? 0;
        } catch {
          return 0;
        }
      },
      set currentTime(seconds) {
        if (typeof seconds === "number" && playerRef.current) {
          try {
            playerRef.current.seekTo(seconds, "seconds");
          } catch {
            // Ignore seek before player is ready
          }
        }
      },
      play() {
        playingRef.current = true;
        setPlaying(true);
        clearTimeout(startTimerRef.current);
        startTimerRef.current = setTimeout(() => setTapThrough(true), START_TIMEOUT_MS);
        return Promise.resolve();
      },
      pause() {
        playingRef.current = false;
        setPlaying(false);
        stopWaitingForStart();
      },
      load() {
        playingRef.current = false;
        setPlaying(false);
        stopWaitingForStart();
      },
    }),
    []
  );

  const wrapperStyle = {
    ...(className ? {} : { width: width || "100%", aspectRatio: "16 / 9", maxHeight: "100%" }),
    overflow: "hidden",
    ...style,
    pointerEvents: tapThrough ? "auto" : "none",
  };

  return (
    <div className={className} style={wrapperStyle} onContextMenu={onContextMenu}>
      <Player
        ref={playerRef}
        url={privacyFriendlyVideoUrl(src)}
        playing={playing}
        controls={Boolean(controls)}
        playsinline={Boolean(playsInline)}
        width="100%"
        height="100%"
        onPlay={() => {
          playingRef.current = true;
          stopWaitingForStart();
          onPlay?.();
        }}
        onPause={() => {
          playingRef.current = false;
        }}
        onEnded={() => {
          playingRef.current = false;
          setPlaying(false);
          stopWaitingForStart();
          onEnded?.();
        }}
        onError={(err) => {
          playingRef.current = false;
          setPlaying(false);
          stopWaitingForStart();
          onError?.(err);
        }}
        config={{
          youtube: {
            playerVars: {
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
            },
          },
          vimeo: {
            playerOptions: {
              playsinline: true,
            },
          },
        }}
      />
    </div>
  );
});

/**
 * Shared room video player.
 * Uses react-player for YouTube and Vimeo links, and keeps a plain <video> element for all other links.
 */
export const RoomVideo = forwardRef(function RoomVideo(
  {
    src,
    className,
    style,
    width,
    controls,
    preload,
    playsInline,
    onLoadedData,
    onPlay,
    onEnded,
    onError,
    onContextMenu,
    ...rest
  },
  ref
) {
  if (isEmbedVideoUrl(src)) {
    return (
      <EmbedVideo
        ref={ref}
        src={src}
        className={className}
        style={style}
        width={width}
        controls={controls}
        playsInline={playsInline}
        onPlay={onPlay}
        onEnded={onEnded}
        onError={onError}
        onContextMenu={onContextMenu}
      />
    );
  }

  return (
    <video
      ref={ref}
      src={src}
      className={className}
      style={style}
      width={width}
      controls={controls}
      preload={preload}
      playsInline={playsInline}
      onLoadedData={onLoadedData}
      onPlay={onPlay}
      onEnded={onEnded}
      onError={onError}
      onContextMenu={onContextMenu}
      {...rest}
    />
  );
});

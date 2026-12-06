"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import styles from "./escrow-explainer.module.css";

const VIDEO_URL = "https://videos.broka.co.ke/education/escrow-explainer.mp4";
const THUMBNAIL_URL = "https://videos.broka.co.ke/education/escrow-explainer-thumbnail.webp";
const VIDEO_LENGTH = "1:15";
const VIDEO_LENGTH_SPOKEN = "1 minute 15 seconds";

export function EscrowExplainerVideo() {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pictureFailed, setPictureFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const picture = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = picture.current;
    if (image && image.complete && image.naturalWidth === 0) setPictureFailed(true);
  }, []);

  function play() {
    // Keep play() inside the user's click for mobile Safari's gesture policy.
    flushSync(() => setPlaying(true));
    const player = video.current;
    if (!player) return;
    player.focus();
    void player.play().catch(() => {
      // Native controls remain available if a browser blocks playback.
    });
  }

  return (
    <figure className={styles.videoCard} data-testid="escrow-explainer">
      <div className={styles.frame}>
        {playing ? (
          <video
            ref={video}
            className={styles.video}
            src={VIDEO_URL}
            controls
            playsInline
            preload="metadata"
            aria-label={`BROKA escrow explainer video, ${VIDEO_LENGTH_SPOKEN}`}
            onError={() => setFailed(true)}
          >
            Your browser can’t play this video.
          </video>
        ) : (
          <button
            type="button"
            className={styles.poster}
            onClick={play}
            aria-label={`Play the escrow explainer video, ${VIDEO_LENGTH_SPOKEN}`}
          >
            {!pictureFailed && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={picture}
                className={styles.thumbnail}
                src={THUMBNAIL_URL}
                width={1112}
                height={624}
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={() => setPictureFailed(true)}
              />
            )}
            <span className={styles.shade} aria-hidden="true" />
            <span className={styles.playMark} aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
            </span>
            <span className={styles.duration} aria-hidden="true">{VIDEO_LENGTH}</span>
          </button>
        )}
      </div>
      <figcaption className={styles.caption}>
        <strong>How escrow works</strong>
        <small>A 1:15 video from BROKA. Watch it before you pay anyone.</small>
      </figcaption>
      {failed && (
        <p className={styles.failed} role="status">
          The video could not be loaded just now. Reload the page to try again.
        </p>
      )}
    </figure>
  );
}

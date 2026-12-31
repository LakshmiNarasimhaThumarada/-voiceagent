"use client";

import { useId } from "react";

export type FriendMood =
  | "idle"
  | "greeting"
  | "listening"
  | "thinking"
  | "speaking"
  | "guest";

interface FriendAvatarProps {
  mood: FriendMood;
  level?: number;
  size?: "sm" | "lg";
}

/**
 * Animated friendly human companion avatar for VoicePilot.
 * Uses pure inline SVG + GPU-accelerated CSS keyframes (0 KB external assets).
 * Matches the warm en-IN-NeerjaNeural voice so users feel like they're talking
 * to a real friend right inside the portal.
 */
export function FriendAvatar({
  mood,
  level = 0,
  size = "lg",
}: FriendAvatarProps) {
  const uid = useId().replace(/:/g, "");
  const isLg = size === "lg";
  const isListening = mood === "listening";
  const isSpeaking = mood === "speaking";
  const isThinking = mood === "thinking";
  const isGreeting = mood === "greeting" || mood === "guest";

  // React gently to live microphone volume while listening.
  const reactScale = isListening ? 1 + Math.min(0.08, level / 450) : 1;
  const dim = isLg ? "h-32 w-32" : "h-11 w-11";
  const badgePos = isLg ? "bottom-1.5 right-2.5 h-4 w-4" : "bottom-0 right-0 h-3 w-3";

  const headClass = isListening
    ? "friend-head-listen"
    : isThinking
      ? "friend-head-think"
      : isSpeaking
        ? "friend-head-speak"
        : "";

  const pupilOffset = isThinking ? "translate(1.8 -1.6)" : isListening ? "translate(0 -0.4)" : "";

  const ringClass = isListening
    ? "ring-emerald-400/80 shadow-[0_0_28px_rgba(52,211,153,0.45)]"
    : isSpeaking
      ? "ring-cyan-400/80 shadow-[0_0_28px_rgba(34,211,238,0.45)]"
      : isThinking
        ? "ring-amber-300/70 shadow-[0_0_24px_rgba(251,191,36,0.3)]"
        : "ring-indigo-300/60 shadow-[0_0_24px_rgba(129,140,248,0.35)]";

  const bgTop = isListening
    ? "#0f766e"
    : isSpeaking
      ? "#1d4ed8"
      : isThinking
        ? "#5b21b6"
        : "#4338ca";
  const bgBottom = isListening
    ? "#042f2e"
    : isSpeaking
      ? "#0c4a6e"
      : isThinking
        ? "#1e1b4b"
        : "#1e1b4b";

  const micLed = isListening ? "#34d399" : isSpeaking ? "#38bdf8" : "#e2e8f0";

  return (
    <span
      className={`relative inline-flex ${dim} shrink-0 items-center justify-center transition-transform duration-100`}
      style={{ transform: `scale(${reactScale})` }}
    >
      {/* Expanding sound halo while listening or speaking */}
      {(isListening || isSpeaking) && (
        <>
          <span
            className={`siri-ring-pulse absolute -inset-1 rounded-full ${
              isListening
                ? "bg-emerald-400/35"
                : "bg-cyan-400/35"
            }`}
          />
          {isLg && (
            <span
              className={`siri-ring-pulse absolute -inset-2.5 rounded-full ${
                isListening
                  ? "bg-teal-400/20"
                  : "bg-indigo-400/25"
              }`}
              style={{ animationDelay: "0.65s" }}
            />
          )}
        </>
      )}

      {/* Portrait container */}
      <span
        className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full ring-2 transition-all duration-300 ${ringClass}`}
      >
        <svg
          viewBox="0 0 120 120"
          className="h-full w-full"
          role="img"
          aria-label="VoicePilot friendly assistant"
        >
          <defs>
            <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={bgTop} />
              <stop offset="55%" stopColor="#4f46e5" stopOpacity="0.85" />
              <stop offset="100%" stopColor={bgBottom} />
            </linearGradient>
            <radialGradient id={`glow-${uid}`} cx="50%" cy="42%" r="52%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.32" />
              <stop offset="55%" stopColor="#a78bfa" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`skin-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fbd1ab" />
              <stop offset="100%" stopColor="#e8a978" />
            </linearGradient>
            <linearGradient id={`hoodie-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="48%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
            <linearGradient id={`hair-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b2620" />
              <stop offset="60%" stopColor="#261714" />
              <stop offset="100%" stopColor="#180f0e" />
            </linearGradient>
            <linearGradient id={`cup-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor={isListening ? "#34d399" : "#38bdf8"} />
            </linearGradient>
            <clipPath id={`clip-${uid}`}>
              <circle cx="60" cy="60" r="60" />
            </clipPath>
          </defs>

          <g clipPath={`url(#clip-${uid})`}>
            {/* Warm backdrop */}
            <rect width="120" height="120" fill={`url(#bg-${uid})`} />
            <circle cx="60" cy="52" r="54" fill={`url(#glow-${uid})`} />

            {/* Subtle twinkling sparkles on greeting */}
            {isLg && isGreeting && (
              <g fill="#fef08a">
                <path
                  className="friend-sparkle"
                  d="M22 28 L24 23 L26 28 L31 30 L26 32 L24 37 L22 32 L17 30 Z"
                />
                <path
                  className="friend-sparkle"
                  style={{ animationDelay: "0.7s" }}
                  d="M96 22 L97.5 18 L99 22 L103 23.5 L99 25 L97.5 29 L96 25 L92 23.5 Z"
                />
              </g>
            )}

            {/* Sound wave arcs beside headphones while listening/speaking */}
            {(isListening || isSpeaking) && isLg && (
              <g
                fill="none"
                stroke={isListening ? "#6ee7b7" : "#7dd3fc"}
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path
                  className="friend-wave-arc"
                  d="M20 46 Q14 55 20 64"
                />
                <path
                  className="friend-wave-arc"
                  style={{ animationDelay: "0.5s" }}
                  d="M100 46 Q106 55 100 64"
                />
              </g>
            )}

            {/* Breathing upper body + hoodie */}
            <g className="friend-breathe">
              {/* Back hair flowing behind shoulders */}
              <path
                d="M32 54 C30 28 43 18 60 18 C77 18 90 28 88 54 L91 88 C91 96 82 100 72 98 L48 98 C38 100 29 96 29 88 Z"
                fill={`url(#hair-${uid})`}
              />

              {/* Shoulders / cozy hoodie */}
              <path
                d="M18 122 C18 98 33 85 52 84 L68 84 C87 85 102 98 102 122 Z"
                fill={`url(#hoodie-${uid})`}
              />
              {/* Soft inner collar curve */}
              <path
                d="M44 85 Q60 99 76 85"
                fill="none"
                stroke="#ffffff"
                strokeOpacity="0.35"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Hoodie drawstrings */}
              <path
                d="M52 94 L51 107 M68 94 L69 107"
                stroke="#f8fafc"
                strokeOpacity="0.7"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="51" cy="108" r="1.4" fill="#f8fafc" fillOpacity="0.85" />
              <circle cx="69" cy="108" r="1.4" fill="#f8fafc" fillOpacity="0.85" />

              {/* Head + neck animated group */}
              <g className={headClass}>
                {/* Neck */}
                <rect
                  x="52"
                  y="73"
                  width="16"
                  height="15"
                  rx="7"
                  fill={`url(#skin-${uid})`}
                />
                {/* Soft chin shadow */}
                <ellipse cx="60" cy="79" rx="7.5" ry="3.2" fill="#9a5c3a" fillOpacity="0.24" />

                {/* Headphone band behind top front hair */}
                <path
                  d="M32 52 C32 28 88 28 88 52"
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d="M32 52 C32 28 88 28 88 52"
                  fill="none"
                  stroke={isListening ? "#34d399" : isSpeaking ? "#38bdf8" : "#c7d2fe"}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />

                {/* Ears */}
                <ellipse cx="38" cy="56" rx="4.2" ry="6" fill="#eba97a" />
                <ellipse cx="82" cy="56" rx="4.2" ry="6" fill="#eba97a" />

                {/* Headphone earcups */}
                <rect
                  x="27"
                  y="47"
                  width="10"
                  height="18"
                  rx="5"
                  fill={`url(#cup-${uid})`}
                  stroke="#0f172a"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                />
                <rect
                  x="83"
                  y="47"
                  width="10"
                  height="18"
                  rx="5"
                  fill={`url(#cup-${uid})`}
                  stroke="#0f172a"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                />

                {/* Face */}
                <ellipse cx="60" cy="54" rx="22" ry="25" fill={`url(#skin-${uid})`} />

                {/* Warm rosy cheeks */}
                <ellipse
                  cx="46"
                  cy="60"
                  rx="5"
                  ry="2.8"
                  fill="#fb7185"
                  fillOpacity={isGreeting || isSpeaking ? 0.36 : 0.24}
                />
                <ellipse
                  cx="74"
                  cy="60"
                  rx="5"
                  ry="2.8"
                  fill="#fb7185"
                  fillOpacity={isGreeting || isSpeaking ? 0.36 : 0.24}
                />

                {/* Eyebrows */}
                <g
                  fill="none"
                  stroke="#2d1a14"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                >
                  {isListening || isGreeting ? (
                    <>
                      <path d="M46 44 Q50.5 40.5 55 43.2" />
                      <path d="M65 43.2 Q69.5 40.5 74 44" />
                    </>
                  ) : isThinking ? (
                    <>
                      <path d="M46 45 Q50.5 43.5 55 44.5" />
                      <path d="M65 42.5 Q69.5 39.8 74 42.5" />
                    </>
                  ) : (
                    <>
                      <path d="M46.5 45 Q50.5 42.8 54.5 44.5" />
                      <path d="M65.5 44.5 Q69.5 42.8 73.5 45" />
                    </>
                  )}
                </g>

                {/* Eyes with natural blink */}
                <g className="friend-blink">
                  {/* Left eye white */}
                  <ellipse cx="50.5" cy="52.5" rx="4" ry="4.4" fill="#ffffff" />
                  {/* Right eye white */}
                  <ellipse cx="69.5" cy="52.5" rx="4" ry="4.4" fill="#ffffff" />

                  {/* Pupils */}
                  <g transform={pupilOffset}>
                    <circle cx="50.5" cy="52.8" r={isListening ? 2.8 : 2.5} fill="#1f1310" />
                    <circle cx="69.5" cy="52.8" r={isListening ? 2.8 : 2.5} fill="#1f1310" />
                    {/* Bright friendly catchlights */}
                    <circle cx="51.6" cy="51.6" r="1.05" fill="#ffffff" />
                    <circle cx="70.6" cy="51.6" r="1.05" fill="#ffffff" />
                    <circle cx="49.5" cy="53.7" r="0.45" fill="#ffffff" fillOpacity="0.8" />
                    <circle cx="68.5" cy="53.7" r="0.45" fill="#ffffff" fillOpacity="0.8" />
                  </g>

                  {/* Soft upper lash curves */}
                  <path
                    d="M46.2 51 Q50.5 47.4 54.8 50.8"
                    fill="none"
                    stroke="#1c100e"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M65.2 50.8 Q69.5 47.4 73.8 51"
                    fill="none"
                    stroke="#1c100e"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </g>

                {/* Cute subtle nose */}
                <path
                  d="M60 56 Q61.8 59.8 59 61"
                  fill="none"
                  stroke="#b5714c"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                />

                {/* Mouth — expressive per state */}
                {isSpeaking ? (
                  <g className="friend-mouth-talk">
                    <path
                      d="M53 65.5 Q60 64.5 67 65.5 Q66.5 72.5 60 72.5 Q53.5 72.5 53 65.5 Z"
                      fill="#9f2a3e"
                    />
                    <path
                      d="M54.5 66 Q60 65.4 65.5 66 Q65 67.8 60 67.8 Q55 67.8 54.5 66 Z"
                      fill="#ffffff"
                      fillOpacity="0.92"
                    />
                    <ellipse cx="60" cy="70.8" rx="3.4" ry="1.6" fill="#fb7185" />
                  </g>
                ) : isGreeting ? (
                  <g>
                    <path
                      d="M52.5 65 Q60 64.2 67.5 65 Q66.5 72.2 60 72.2 Q53.5 72.2 52.5 65 Z"
                      fill="#9f2a3e"
                    />
                    <path
                      d="M54 65.6 Q60 65 66 65.6 Q65.2 67.6 60 67.6 Q54.8 67.6 54 65.6 Z"
                      fill="#ffffff"
                    />
                    <ellipse cx="60" cy="70.6" rx="3.3" ry="1.4" fill="#fb7185" />
                  </g>
                ) : isListening ? (
                  <path
                    d="M54.5 66.2 Q60 71 65.5 66.2"
                    fill="none"
                    stroke="#7f2d38"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                  />
                ) : isThinking ? (
                  <path
                    d="M55.5 67.5 Q60.5 66 64.5 67.8"
                    fill="none"
                    stroke="#7f2d38"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M53.5 65.8 Q60 71.5 66.5 65.8"
                    fill="none"
                    stroke="#7f2d38"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}

                {/* Layered front hair & warm sheen */}
                <path
                  d="M36 48 C36 28 49 23 60 23 C73 23 84 29 84 49 C78 39 70 36 62 39 C54 34 44 37 36 48 Z"
                  fill={`url(#hair-${uid})`}
                />
                <path
                  d="M44 31 Q58 26 73 32"
                  fill="none"
                  stroke="#7c5b50"
                  strokeOpacity="0.45"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                {/* Tiny friendly bindi / sparkle dot matching Indian neural voice */}
                <circle cx="60" cy="42.5" r="1.2" fill="#fb7185" fillOpacity="0.85" />

                {/* Headset microphone boom + glowing indicator */}
                <path
                  d="M33 61 Q36 70 50 70"
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle
                  cx="51"
                  cy="70"
                  r="2.4"
                  fill={micLed}
                  stroke="#0f172a"
                  strokeOpacity="0.35"
                  strokeWidth="0.7"
                />
              </g>

              {/* Friendly waving hand */}
              {(isGreeting || mood === "idle") && (
                <g className={isGreeting ? "friend-wave" : "friend-wave-subtle"}>
                  {/* Sleeve cuff */}
                  <rect
                    x="86"
                    y="88"
                    width="11"
                    height="18"
                    rx="5"
                    transform="rotate(-18 91 96)"
                    fill="#818cf8"
                  />
                  {/* Palm */}
                  <ellipse
                    cx="96"
                    cy="83"
                    rx="6.2"
                    ry="7"
                    transform="rotate(-14 96 83)"
                    fill={`url(#skin-${uid})`}
                  />
                  {/* Fingers */}
                  <rect x="91" y="72.5" width="2.6" height="8" rx="1.3" transform="rotate(-18 92 76)" fill="#fbd1ab" />
                  <rect x="94.5" y="71.2" width="2.6" height="8.5" rx="1.3" transform="rotate(-8 95 75)" fill="#fbd1ab" />
                  <rect x="98" y="72.2" width="2.5" height="8" rx="1.2" transform="rotate(4 99 76)" fill="#fbd1ab" />
                  <rect x="100.8" y="74.5" width="2.3" height="6.8" rx="1.1" transform="rotate(14 101 77)" fill="#fbd1ab" />
                  {/* Thumb */}
                  <rect x="88" y="79" width="2.8" height="6.2" rx="1.4" transform="rotate(-48 89 82)" fill="#fbd1ab" />
                </g>
              )}
            </g>

            {/* Floating thought bubbles while thinking/transcribing */}
            {isThinking && isLg && (
              <g fill="#fde68a">
                <circle className="friend-dot-1" cx="92" cy="30" r="2.2" />
                <circle className="friend-dot-2" cx="99" cy="24" r="3" />
                <circle className="friend-dot-3" cx="106" cy="17" r="3.8" fill="#fef3c7" />
              </g>
            )}
          </g>
        </svg>
      </span>

      {/* Live online presence dot (subtle friend-is-here cue) */}
      <span className={`absolute ${badgePos} flex items-center justify-center`}>
        <span
          className={`friend-online-ping absolute inline-flex h-full w-full rounded-full ${
            isListening ? "bg-emerald-400" : isSpeaking ? "bg-cyan-400" : "bg-emerald-400"
          }`}
        />
        <span
          className={`relative inline-flex h-full w-full rounded-full border-2 border-slate-950 ${
            isListening
              ? "bg-emerald-400"
              : isSpeaking
                ? "bg-cyan-400"
                : isThinking
                  ? "bg-amber-400"
                  : "bg-emerald-400"
          }`}
        />
      </span>
    </span>
  );
}

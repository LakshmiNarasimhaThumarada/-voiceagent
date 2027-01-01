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
  /** Shows subtle extra perked-up energy when live speech is detected. */
  userSpeaking?: boolean;
  size?: "sm" | "lg";
}

function CartoonGlove({
  x,
  y,
  rotate = 0,
  flip = false,
}: {
  x: number;
  y: number;
  rotate?: number;
  flip?: boolean;
}) {
  const sx = flip ? -1 : 1;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${sx} 1)`}>
      {/* Wrist cuff */}
      <ellipse
        cx="0"
        cy="6"
        rx="6.2"
        ry="3.4"
        fill="#fffdf7"
        stroke="#2f1606"
        strokeWidth="2.4"
      />
      {/* Palm */}
      <path
        d="M-6 4 C-9 -1 -12 -3 -10 -7 C-8 -10 -4 -8 -3 -4 C-3 -10 -1 -13 2 -12 C4 -11 4 -7 3 -4 C5 -10 8 -12 10 -10 C12 -8 10 -4 8 -1 C11 -5 13 -5 14 -2 C15 1 11 5 6 7 C2 9 -4 8 -6 4 Z"
        fill="#fffdf7"
        stroke="#2f1606"
        strokeWidth="2.3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Classic 3 cartoon glove stitch lines */}
      <path
        d="M-3 1.5 L-3.5 4.2 M0.5 1 L0.5 4.2 M4 1.5 L4.5 4"
        stroke="#2f1606"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * VoicePilot's original retro rubber-hose animated floating mascot.
 * Inspired by classic 1930s/1950s holographic cartoon buddies — warm glowing
 * compass-dial body, expressive pie-cut eyes, bendy rubber-hose arms with
 * white cartoon gloves that wave, cup behind ear, tap chin, and gesture
 * automatically while talking!
 */
export function FriendAvatar({
  mood,
  level = 0,
  userSpeaking = false,
  size = "lg",
}: FriendAvatarProps) {
  const uid = useId().replace(/:/g, "");
  const isLg = size === "lg";
  const isListening = mood === "listening";
  const isSpeaking = mood === "speaking";
  const isThinking = mood === "thinking";
  const isGreeting = mood === "greeting" || mood === "guest";

  // Subtle bounce tied to live mic volume while user talks
  const liveScale = isListening && userSpeaking ? 1 + Math.min(0.09, level / 360) : 1;
  const dim = isLg ? "h-40 w-40" : "h-16 w-16";

  const bodyAnim = isSpeaking
    ? "toon-body-speak"
    : isListening
      ? userSpeaking
        ? "toon-body-listen-active"
        : "toon-body-listen"
      : isGreeting
        ? "toon-body-greet"
        : isThinking
          ? "toon-body-think"
          : "toon-body-float";

  const tipColor = isListening
    ? userSpeaking
      ? "#34d399"
      : "#6ee7b7"
    : isSpeaking
      ? "#fef08a"
      : isThinking
        ? "#fde047"
        : "#fff3b0";

  const auraColor = isListening
    ? userSpeaking
      ? "#10b981"
      : "#f59e0b"
    : isSpeaking
      ? "#fb923c"
      : isThinking
        ? "#facc15"
        : "#f97316";

  const pupilShift = isThinking
    ? "translate(3 -4)"
    : isListening
      ? "translate(0 1)"
      : "";

  const pupilClass = mood === "idle" ? "toon-glance" : "";

  return (
    <span
      className={`relative inline-flex ${dim} shrink-0 select-none items-center justify-center transition-transform duration-100`}
      style={{ transform: `scale(${liveScale})` }}
    >
      <svg
        viewBox="0 0 180 185"
        className="h-full w-full overflow-visible drop-shadow-[0_10px_22px_rgba(249,115,22,0.45)]"
        role="img"
        aria-label="VoicePilot animated mascot"
      >
        <defs>
          {/* Radiant retro hologram glow */}
          <radialGradient id={`aura-${uid}`} cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor={auraColor} stopOpacity="0.62" />
            <stop offset="58%" stopColor="#fb923c" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
          </radialGradient>

          {/* Warm luminous honey-tangerine body */}
          <radialGradient id={`body-${uid}`} cx="40%" cy="34%" r="68%">
            <stop offset="0%" stopColor="#ffe17d" />
            <stop offset="38%" stopColor="#ffb238" />
            <stop offset="78%" stopColor="#ff7b1a" />
            <stop offset="100%" stopColor="#e85d04" />
          </radialGradient>

          {/* Inner bright vintage dial face */}
          <radialGradient id={`face-${uid}`} cx="46%" cy="38%" r="58%">
            <stop offset="0%" stopColor="#fff7d6" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#ffd166" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#d9480f" stopOpacity="0.18" />
          </radialGradient>

          {/* Subtle retro scanlines clip */}
          <pattern
            id={`scan-${uid}`}
            width="6"
            height="4"
            patternUnits="userSpaceOnUse"
          >
            <rect width="6" height="1.2" fill="#fff8dc" fillOpacity="0.1" />
          </pattern>

          <clipPath id={`bodyClip-${uid}`}>
            <circle cx="90" cy="90" r="46" />
          </clipPath>
        </defs>

        {/* Grounded floating shadow underneath boots */}
        <ellipse
          cx="90"
          cy="173"
          rx="28"
          ry="6"
          fill="#0f172a"
          fillOpacity="0.42"
          className="toon-shadow"
        />

        {/* Radiant glowing aura behind mascot */}
        <circle
          cx="90"
          cy="89"
          r="76"
          fill={`url(#aura-${uid})`}
          className={isSpeaking || userSpeaking ? "toon-aura-pulse" : "toon-aura-soft"}
        />

        {/* Expanding sound ripples while speaking or actively hearing user */}
        {isLg && (isSpeaking || (isListening && userSpeaking)) && (
          <g
            fill="none"
            stroke={isListening ? "#6ee7b7" : "#fde047"}
            strokeWidth="2.8"
            strokeLinecap="round"
          >
            <circle cx="90" cy="90" r="56" className="toon-ripple-1" />
            <circle cx="90" cy="90" r="56" className="toon-ripple-2" />
          </g>
        )}

        {/* Twinkling retro cartoon stars on greeting */}
        {isLg && isGreeting && (
          <g fill="#fef08a" stroke="#2f1606" strokeWidth="1.4" strokeLinejoin="round">
            <path
              className="toon-star-1"
              d="M24 38 L27 29 L30 38 L39 41 L30 44 L27 53 L24 44 L15 41 Z"
            />
            <path
              className="toon-star-2"
              d="M154 28 L156.5 21 L159 28 L166 30.5 L159 33 L156.5 40 L154 33 L147 30.5 Z"
            />
          </g>
        )}

        {/* Floating thought puffs + tiny "?" when thinking */}
        {isLg && isThinking && (
          <g>
            <circle className="friend-dot-1" cx="136" cy="48" r="3.6" fill="#fff7d6" stroke="#2f1606" strokeWidth="1.8" />
            <circle className="friend-dot-2" cx="146" cy="36" r="5.2" fill="#fff7d6" stroke="#2f1606" strokeWidth="1.9" />
            <g className="friend-dot-3">
              <circle cx="158" cy="20" r="10.5" fill="#fef08a" stroke="#2f1606" strokeWidth="2.2" />
              <text
                x="158"
                y="25"
                textAnchor="middle"
                fontSize="13"
                fontWeight="900"
                fill="#2f1606"
              >
                ?
              </text>
            </g>
          </g>
        )}

        {/* Sound wave arcs flowing into cupped ear while listening */}
        {isLg && isListening && (
          <g
            fill="none"
            stroke={userSpeaking ? "#34d399" : "#fde68a"}
            strokeWidth="3"
            strokeLinecap="round"
          >
            <path className="toon-ear-wave-1" d="M151 64 Q159 75 151 86" />
            <path className="toon-ear-wave-2" d="M159 58 Q170 75 159 92" />
          </g>
        )}

        {/* ===== FULL ANIMATED CHARACTER GROUP ===== */}
        <g className={bodyAnim}>
          {/* === RUBBER-HOSE LEGS + BOUNCY VINTAGE BOOTS === */}
          <g className={isGreeting || isSpeaking ? "toon-legs-kick" : "toon-legs-idle"}>
            {/* Left leg */}
            <path
              d="M76 132 Q70 147 72 158"
              fill="none"
              stroke="#2f1606"
              strokeWidth="7.2"
              strokeLinecap="round"
            />
            {/* Left shoe */}
            <g transform="translate(65 157)">
              <ellipse cx="4" cy="4" rx="11.5" ry="6.2" fill="#3b1d0c" stroke="#2f1606" strokeWidth="2.4" />
              <ellipse cx="0" cy="2.3" rx="4.2" ry="1.8" fill="#ffffff" fillOpacity="0.45" transform="rotate(-14 0 2.3)" />
              <ellipse cx="8" cy="-1.2" rx="5.2" ry="2.6" fill="#ff9f1c" stroke="#2f1606" strokeWidth="1.8" />
            </g>

            {/* Right leg */}
            <path
              d="M104 132 Q110 147 108 158"
              fill="none"
              stroke="#2f1606"
              strokeWidth="7.2"
              strokeLinecap="round"
            />
            {/* Right shoe */}
            <g transform="translate(115 157)">
              <ellipse cx="-4" cy="4" rx="11.5" ry="6.2" fill="#3b1d0c" stroke="#2f1606" strokeWidth="2.4" />
              <ellipse cx="0" cy="2.3" rx="4.2" ry="1.8" fill="#ffffff" fillOpacity="0.45" transform="rotate(14 0 2.3)" />
              <ellipse cx="-8" cy="-1.2" rx="5.2" ry="2.6" fill="#ff9f1c" stroke="#2f1606" strokeWidth="1.8" />
            </g>
          </g>

          {/* === LEFT ARM (Rubber-hose + White Glove) === */}
          {isSpeaking ? (
            <g className="toon-arm-talk-left">
              <path
                d="M46 96 Q24 88 22 66"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={21} y={60} rotate={-22} />
            </g>
          ) : isGreeting ? (
            <g className="toon-arm-cheer-left">
              <path
                d="M46 96 Q26 84 22 62"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={21} y={56} rotate={-25} />
            </g>
          ) : isThinking ? (
            <g>
              {/* Hand resting thoughtfully on hip */}
              <path
                d="M46 97 Q25 104 38 120"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={41} y={120} rotate={120} />
            </g>
          ) : isListening ? (
            <g className="toon-arm-listen-left">
              {/* Warm open welcoming gesture */}
              <path
                d="M46 98 Q26 108 26 90"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={26} y={84} rotate={-12} />
            </g>
          ) : (
            <g className="toon-arm-idle-left">
              {/* Casual friendly sway */}
              <path
                d="M46 98 Q28 110 34 124"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={36} y={124} rotate={110} />
            </g>
          )}

          {/* === RIGHT ARM (Waves automatically, cups ear, taps chin, gestures!) === */}
          {isListening ? (
            <g className="toon-arm-ear">
              {/* Cupped hand behind ear: "I'm all ears!" */}
              <path
                d="M133 95 Q156 90 144 68"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={141} y={64} rotate={-36} flip />
            </g>
          ) : isThinking ? (
            <g className="toon-arm-chin">
              {/* Tapping gloved hand on chin thoughtfully */}
              <path
                d="M132 100 Q140 128 108 118"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={102} y={116} rotate={-55} flip />
            </g>
          ) : isSpeaking ? (
            <g className="toon-arm-talk-right">
              {/* Expressive storytelling gesture */}
              <path
                d="M134 95 Q156 84 156 62"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={156} y={56} rotate={18} flip />
            </g>
          ) : isGreeting ? (
            <g className="toon-arm-wave-big">
              {/* Big enthusiastic wave! */}
              <path
                d="M134 94 Q158 80 156 50"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={156} y={44} rotate={18} flip />
            </g>
          ) : (
            <g className="toon-arm-idle-wave">
              {/* Waves automatically on its own even when idle! */}
              <path
                d="M134 96 Q156 86 154 62"
                fill="none"
                stroke="#2f1606"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <CartoonGlove x={154} y={56} rotate={14} flip />
            </g>
          )}

          {/* === BOUNCY RETRO ANTENNA (VoicePilot compass curl) === */}
          <g className="toon-antenna">
            <path
              d="M90 43 C90 30 98 25 94 17"
              fill="none"
              stroke="#2f1606"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <circle
              cx="94"
              cy="15"
              r="6.2"
              fill={tipColor}
              stroke="#2f1606"
              strokeWidth="2.5"
            />
            <circle cx="92" cy="13" r="2" fill="#ffffff" fillOpacity="0.9" />
          </g>

          {/* === ROUND GLOWING RETRO COMPASS-DIAL BODY === */}
          <circle
            cx="90"
            cy="90"
            r="47"
            fill={`url(#body-${uid})`}
            stroke="#2f1606"
            strokeWidth="3.8"
          />

          {/* Inner clipped sheen, scanlines & compass ticks */}
          <g clipPath={`url(#bodyClip-${uid})`}>
            <circle cx="90" cy="90" r="46" fill={`url(#face-${uid})`} />
            <rect x="40" y="40" width="100" height="100" fill={`url(#scan-${uid})`} />

            {/* Glossy top curved highlight */}
            <ellipse
              cx="74"
              cy="56"
              rx="20"
              ry="9"
              fill="#fffbe6"
              fillOpacity="0.45"
              transform="rotate(-22 74 56)"
            />

            {/* Subtle VoicePilot compass ring ticks (original motif, NOT a clock) */}
            <circle
              cx="90"
              cy="90"
              r="41"
              fill="none"
              stroke="#7c2d12"
              strokeOpacity="0.22"
              strokeWidth="1.6"
              strokeDasharray="3 8"
            />
            <polygon points="90,46 93,52 87,52" fill="#fff7d6" fillOpacity="0.7" stroke="#2f1606" strokeWidth="1" />
            <polygon points="90,134 93,128 87,128" fill="#fff7d6" fillOpacity="0.45" stroke="#2f1606" strokeWidth="0.9" />
            <polygon points="46,90 52,87 52,93" fill="#fff7d6" fillOpacity="0.45" stroke="#2f1606" strokeWidth="0.9" />
            <polygon points="134,90 128,87 128,93" fill="#fff7d6" fillOpacity="0.45" stroke="#2f1606" strokeWidth="0.9" />
          </g>

          {/* === EXPRESSIVE VINTAGE CARTOON FACE === */}
          {/* Warm rosy cheeks */}
          <ellipse cx="64" cy="96" rx="7.5" ry="4.4" fill="#ef4444" fillOpacity="0.28" />
          <ellipse cx="116" cy="96" rx="7.5" ry="4.4" fill="#ef4444" fillOpacity="0.28" />

          {/* Dancing Eyebrows */}
          <g
            fill="none"
            stroke="#2f1606"
            strokeWidth="3.2"
            strokeLinecap="round"
            className={isSpeaking ? "toon-brows-talk" : ""}
          >
            {isListening || isGreeting ? (
              <>
                <path d="M64 64 Q73 56 83 62" />
                <path d="M97 62 Q107 56 116 64" />
              </>
            ) : isThinking ? (
              <>
                <path d="M64 67 Q73 64 82 66" />
                <path d="M98 61 Q107 54 116 62" />
              </>
            ) : (
              <>
                <path d="M65 66 Q73 60 82 64" />
                <path d="M98 64 Q107 60 115 66" />
              </>
            )}
          </g>

          {/* Big Classic Pie-Cut Cartoon Eyes with Natural Blink */}
          <g className="toon-blink">
            {isGreeting ? (
              /* Joyful squinting laugh-smile eyes! */
              <g fill="none" stroke="#2f1606" strokeWidth="4.2" strokeLinecap="round">
                <path d="M66 84 Q74 71 83 84" />
                <path d="M97 84 Q106 71 114 84" />
              </g>
            ) : (
              <>
                {/* Left eye sclera */}
                <ellipse
                  cx="75"
                  cy="81"
                  rx={isListening ? 11.5 : 10.6}
                  ry={isListening ? 15.2 : 13.8}
                  fill="#fffaf0"
                  stroke="#2f1606"
                  strokeWidth="2.8"
                />
                {/* Right eye sclera */}
                <ellipse
                  cx="105"
                  cy="81"
                  rx={isListening ? 11.5 : 10.6}
                  ry={isListening ? 15.2 : 13.8}
                  fill="#fffaf0"
                  stroke="#2f1606"
                  strokeWidth="2.8"
                />

                {/* Pie-cut pupils */}
                <g className={pupilClass}>
                  <g transform={pupilShift}>
                    <ellipse cx="75" cy="82" rx="6" ry="7.6" fill="#2f1606" />
                    <ellipse cx="105" cy="82" rx="6" ry="7.6" fill="#2f1606" />
                    {/* Classic vintage triangular pie-cut sparkle wedge */}
                    <polygon points="75,82 82.5,75.5 82.5,82.5" fill="#fffaf0" />
                    <polygon points="105,82 112.5,75.5 112.5,82.5" fill="#fffaf0" />
                    <circle cx="72" cy="85" r="1.4" fill="#fffaf0" fillOpacity="0.55" />
                    <circle cx="102" cy="85" r="1.4" fill="#fffaf0" fillOpacity="0.55" />
                  </g>
                </g>

                {/* Cute retro lash ticks on outer corners */}
                <path
                  d="M65 74 L60 70 M64 79 L59 78 M115 74 L120 70 M116 79 L121 78"
                  stroke="#2f1606"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </>
            )}
          </g>

          {/* Expressive Cartoon Mouth */}
          {isSpeaking ? (
            <g className="toon-mouth-talk">
              <path
                d="M73 102 Q90 100 107 102 Q105 122 90 122 Q75 122 73 102 Z"
                fill="#5c1610"
                stroke="#2f1606"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Bright cartoon top teeth arc */}
              <path
                d="M76 103.5 Q90 102 104 103.5 Q102 108 90 108 Q78 108 76 103.5 Z"
                fill="#fffdf7"
              />
              {/* Cute rosy tongue */}
              <ellipse cx="90" cy="117" rx="8.5" ry="4.2" fill="#fb7185" />
            </g>
          ) : isGreeting ? (
            <g>
              <path
                d="M71 101 Q90 99 109 101 Q106 122 90 122 Q74 122 71 101 Z"
                fill="#5c1610"
                stroke="#2f1606"
                strokeWidth="2.9"
                strokeLinejoin="round"
              />
              <path
                d="M74 102.8 Q90 101.2 106 102.8 Q104 107.8 90 107.8 Q76 107.8 74 102.8 Z"
                fill="#fffdf7"
              />
              <ellipse cx="90" cy="116.5" rx="9" ry="4.4" fill="#fb7185" />
            </g>
          ) : isListening ? (
            <g>
              {/* Interested "ooh, I'm listening!" open smile */}
              <ellipse
                cx="90"
                cy="108"
                rx="9.5"
                ry={userSpeaking ? 8.2 : 6.2}
                fill="#5c1610"
                stroke="#2f1606"
                strokeWidth="2.8"
              />
              <ellipse cx="90" cy="111.5" rx="5.2" ry="2.6" fill="#fb7185" />
            </g>
          ) : isThinking ? (
            <path
              d="M79 108 Q88 104 99 109"
              fill="none"
              stroke="#2f1606"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          ) : (
            <g>
              {/* Cheeky warm vintage smile */}
              <path
                d="M72 102 Q90 116 108 102"
                fill="none"
                stroke="#2f1606"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
              <path d="M70 100.5 L73.5 103.5 M110 100.5 L106.5 103.5" stroke="#2f1606" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
}

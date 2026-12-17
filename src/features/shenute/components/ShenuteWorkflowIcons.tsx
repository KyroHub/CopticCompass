type ShenuteIconProps = {
  className?: string;
};

/**
 * Bespoke Shenute AI Coptology workflow pictograms on the canonical 48x48 brand
 * grid (`07_shenute_ai/S7_shenute_feature_pictograms`).
 */
export function ShenuteAskIcon({ className }: ShenuteIconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M8 11A5 5 0 0 1 13 6H35A5 5 0 0 1 40 11V27A5 5 0 0 1 35 32H21L13 40V32A5 5 0 0 1 8 27Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 11.2Q25.1 17.9 31.8 19Q25.1 20.1 24 26.8Q22.9 20.1 16.2 19Q22.9 17.9 24 11.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ShenuteTranslateIcon({ className }: ShenuteIconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5 7H26V24H14L8 29V24H5Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23 20H43V36H39V41L34 36H23V24"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 11.2L11.8 20H14L14.8 18H17.3L18.2 20H20.3L16.7 11.2ZM15.3 16.4L16.1 14.2L16.8 16.4Z"
        fill="currentColor"
      />
      <path
        d="M33 23.8L29.5 32.5H31.6L32.3 30.6H34.7L35.4 32.5H37.5L34.1 23.8ZM32.8 29L33.5 26.9L34.2 29Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ShenuteGrammarIcon({ className }: ShenuteIconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M24 15C19 11 12 10.5 6 12V38C12 36.5 19 37 24 41C29 37 36 36.5 42 38V17M24 15V41M10.5 18.5C13.5 17.8 17 18 20 19.2M10.5 24.5C13.5 23.8 17 24 20 25.2M37.5 24.5C34.5 23.8 31 24 28 25.2"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M38 4.5Q38.9 9.1 43.5 10Q38.9 10.9 38 15.5Q37.1 10.9 32.5 10Q37.1 9.1 38 4.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ShenuteOcrIcon({ className }: ShenuteIconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M7 15V10A3 3 0 0 1 10 7H15M33 7H38A3 3 0 0 1 41 10V15M41 33V38A3 3 0 0 1 38 41H33M15 41H10A3 3 0 0 1 7 38V33"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="24"
        cy="17.5"
        r="4.2"
        stroke="currentColor"
        strokeWidth="2.6"
      />
      <path
        d="M24 21.8V35.5M17.5 26.2H30.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

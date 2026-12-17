import Image from "next/image";

import { cx } from "@/lib/classes";

type ShenuteAvatarSize = "sm" | "md" | "lg";
type ShenuteAvatarShape = "circle" | "rounded";
type ShenuteAvatarState = "idle" | "speaking" | "thinking";

type ShenuteAvatarProps = {
  className?: string;
  shape?: ShenuteAvatarShape;
  size?: ShenuteAvatarSize;
  state?: ShenuteAvatarState;
};

const SIZE_CLASSES: Record<
  ShenuteAvatarSize,
  {
    boxClassName: string;
    imageSizes: string;
  }
> = {
  sm: {
    boxClassName: "h-8 w-8",
    imageSizes: "32px",
  },
  md: {
    boxClassName: "h-9 w-9",
    imageSizes: "36px",
  },
  lg: {
    boxClassName: "h-12 w-12 md:h-14 md:w-14",
    imageSizes: "(max-width: 768px) 48px, 56px",
  },
};

const STATE_RING_CLASSES: Record<ShenuteAvatarState, string> = {
  idle: "ring-1 ring-accent/30 dark:ring-gold/30",
  speaking: "ring-2 ring-coptic/60 dark:ring-coptic/70",
  thinking: "ring-2 ring-accent/55 animate-pulse dark:ring-gold/55",
};

export function ShenuteAvatar({
  className,
  shape = "rounded",
  size = "md",
  state = "idle",
}: ShenuteAvatarProps) {
  const { boxClassName, imageSizes } = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative shrink-0 items-end justify-center overflow-hidden bg-gold-soft shadow-sm dark:bg-ink",
        !className?.includes("hidden") && "inline-flex",
        shape === "circle" ? "rounded-full" : "rounded-lg",
        boxClassName,
        STATE_RING_CLASSES[state],
        className,
      )}
    >
      <Image
        src="/shenute/S1_shenute_avatar_color.svg"
        alt=""
        fill
        sizes={imageSizes}
        className="object-contain object-bottom p-0.5 dark:hidden"
      />
      <Image
        src="/shenute/S2_shenute_avatar_on_ink.svg"
        alt=""
        fill
        sizes={imageSizes}
        className="hidden object-cover object-bottom dark:block"
      />
    </span>
  );
}

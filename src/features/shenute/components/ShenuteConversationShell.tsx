import { AuthGateNotice } from "@/components/AuthGateNotice";
import { SurfacePanel } from "@/components/SurfacePanel";
import { cx } from "@/lib/classes";

import type { ReactNode } from "react";

type ShenuteConversationShellProps = {
  accessMessage: string;
  children: ReactNode;
  isAccessBlocked: boolean;
  title: string;
};

export function ShenuteConversationShell({
  accessMessage,
  children,
  isAccessBlocked,
  title,
}: ShenuteConversationShellProps) {
  return (
    <SurfacePanel
      rounded="lg"
      shadow="panel"
      className="relative overflow-hidden"
    >
      {isAccessBlocked ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-surface/35 backdrop-blur-[2px] backdrop-brightness-95 dark:bg-paper/35"
          />
          <div className="absolute inset-0 z-20 flex items-center justify-center px-4 pb-10 pt-14 sm:px-6 md:px-10 md:pb-12 md:pt-16">
            <AuthGateNotice
              actionClassName="px-6"
              align="center"
              className="w-full max-w-lg shadow-panel"
              size="comfortable"
              title={title}
            >
              {accessMessage}
            </AuthGateNotice>
          </div>
        </>
      ) : null}

      <div
        aria-hidden={isAccessBlocked || undefined}
        inert={isAccessBlocked || undefined}
        className={cx(
          "flex h-[calc(100dvh-9rem)] min-h-[24rem] flex-col transition-all duration-300 sm:h-[calc(100dvh-10rem)] md:h-[calc(100dvh-20rem)] md:min-h-[26rem] lg:h-[calc(100dvh-21rem)] lg:min-h-[26rem]",
          isAccessBlocked &&
            "min-h-[26rem] pointer-events-none select-none blur-[6px] opacity-70 md:min-h-[28rem] lg:min-h-[28rem]",
        )}
      >
        {children}
      </div>
    </SurfacePanel>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { Smartphone } from "lucide-react";

interface PhoneFrameShellProps {
  phoneFrameMode: boolean;
  onTogglePhoneFrame: () => void;
  children: ReactNode;
}

function detectDesktopBrowser(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  const isWide = window.matchMedia("(min-width: 768px)").matches;
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
  return isWide && !isStandalone;
}

export function PhoneFrameShell({
  phoneFrameMode,
  onTogglePhoneFrame,
  children,
}: PhoneFrameShellProps) {
  const [canShowFrame, setCanShowFrame] = useState<boolean>(detectDesktopBrowser);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mqWide = window.matchMedia("(min-width: 768px)");
    const mqStandalone = window.matchMedia("(display-mode: standalone)");
    const update = () => setCanShowFrame(mqWide.matches && !mqStandalone.matches);
    update();
    mqWide.addEventListener("change", update);
    mqStandalone.addEventListener("change", update);
    return () => {
      mqWide.removeEventListener("change", update);
      mqStandalone.removeEventListener("change", update);
    };
  }, []);

  const renderFrame = canShowFrame && phoneFrameMode;

  return (
    <div className="h-dvh w-full overflow-hidden bg-[#040706] text-ink-primary">
      {canShowFrame && (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePhoneFrame}
            title={
              phoneFrameMode
                ? "Переключить в полноэкранный режим"
                : "Включить превью смартфона (390dp)"
            }
            className={`tap-press inline-flex h-11 items-center gap-2 rounded-control border px-3.5 text-xs font-medium backdrop-blur-xl ${
              phoneFrameMode
                ? "surface-active text-brand-soft"
                : "surface-l1 text-ink-primary"
            }`}
          >
            <Smartphone className="h-4 w-4" strokeWidth={1.75} />
            <span>{phoneFrameMode ? "Превью · 390dp" : "Рамка телефона"}</span>
          </button>
        </div>
      )}

      {renderFrame ? (
        <div className="mx-auto flex h-dvh w-full items-center justify-center px-3 py-4">
          <div className="relative flex h-[844px] max-h-[94dvh] w-[390px] max-w-full flex-col overflow-hidden rounded-[44px] border-[7px] border-[#1A2621] bg-surface-canvas shadow-[0_30px_90px_rgba(0,0,0,0.85)] ring-1 ring-white/10">
            <div className="pointer-events-none flex h-7 shrink-0 items-center justify-center bg-surface-canvas">
              <div className="h-3 w-3 rounded-full border border-[#86C7AE]/20 bg-[#030504]" />
            </div>
            <div
              id="app-shell"
              className="relative flex min-h-0 flex-1 transform-gpu flex-col overflow-hidden"
            >
              {children}
            </div>
            <div className="pointer-events-none flex h-5 shrink-0 items-center justify-center bg-surface-canvas">
              <div className="h-1 w-28 rounded-full bg-white/20" />
            </div>
          </div>
        </div>
      ) : (
        <div
          id="app-shell"
          className="relative flex h-dvh w-full transform-gpu flex-col overflow-hidden"
        >
          {children}
        </div>
      )}
    </div>
  );
}

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export function ModalPortal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  const target = document.getElementById("app-shell") ?? document.body;
  return createPortal(children, target);
}

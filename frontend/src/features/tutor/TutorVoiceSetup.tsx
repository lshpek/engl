import { AlertTriangle, ArrowLeft, Check, Loader2, Mic, Play, Volume2 } from "lucide-react";
import type { TutorVoiceRole, TutorVoiceTone } from "../../shared/types/tutor";
import { TutorAvatar3D } from "./TutorAvatar3D";

interface TutorVoiceSetupProps {
  role?: TutorVoiceRole;
  tone?: TutorVoiceTone;
  previewing: boolean;
  previewLoading: boolean;
  previewText: string | null;
  error: string | null;
  starting: boolean;
  handsFree: boolean;
  onHandsFree: (value: boolean) => void;
  onPreview: () => void;
  onStart: () => void;
  onClose: () => void;
}

const FALLBACK_DESCRIPTION = "Tough-love тренер: жёстко, резко и без сахара. Честно указывает на ошибки и требует повторить.";
const FALLBACK_WARNING = "Строгий режим: подкалывает ошибки и лень, но не унижает и не оскорбляет. Это учебная жёсткая подача.";
const FALLBACK_SAMPLE = "That was weak. Try again — properly this time.";

export function TutorVoiceSetup({
  role, tone, previewing, previewLoading, previewText, error, starting, handsFree,
  onHandsFree, onPreview, onStart, onClose,
}: TutorVoiceSetupProps) {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#080b0a]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_32%,rgba(240,75,54,0.25),transparent_58%)]" />
      <header className="relative z-10 flex shrink-0 items-center gap-3 px-4 pb-2 pt-4">
        <button type="button" onClick={onClose} aria-label="Закрыть голосовой режим" className="tap-press flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-ink-primary">Голосовой урок</h2>
          <p className="truncate text-[10px] text-ink-tertiary">ИИ-учитель · Angry-режим</p>
        </div>
        <span className="rounded-full border border-[#FF5A3D]/30 bg-[#FF5A3D]/10 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#FF8A66]">Angry</span>
      </header>

      <div className="no-scrollbar relative z-10 min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <div className="mx-auto flex w-full max-w-[420px] flex-col">
          <div className="relative mx-auto h-[248px] w-full max-w-[370px]">
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-[215px] w-[280px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF5A3D]/15 blur-3xl" />
            <TutorAvatar3D mood="angry" gesture={previewing ? "flare" : "idle"} className="relative h-full w-full" />
          </div>
          <div className="text-center">
            <h3 className="font-display text-[34px] leading-none tracking-[-0.02em] text-ink-primary">Злой режим</h3>
            <p className="mx-auto mt-2.5 max-w-[330px] text-[12px] leading-relaxed text-ink-secondary">{role?.description ?? FALLBACK_DESCRIPTION}</p>
          </div>

          <section className="mt-4 rounded-[20px] border border-[#FF5A3D]/25 bg-[#1a100d]/80 p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#FF5A3D]/15 text-[#FF8A66]"><Volume2 className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-semibold text-ink-primary">{tone?.label ?? "Оникс · глубокий"}</div>
                <div className="mt-0.5 truncate text-[10px] text-ink-tertiary">{tone?.description ?? "Низкий мужской голос с жёсткой подачей"}</div>
              </div>
              <button type="button" onClick={onPreview} disabled={previewLoading} className="btn-secondary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[13px] px-3 text-[10.5px] font-medium disabled:opacity-50">
                {previewLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : previewing ? <Check className="h-3.5 w-3.5 text-brand-soft" /> : <Play className="h-3.5 w-3.5" fill="currentColor" />}
                {previewing ? "Играет" : "Послушать"}
              </button>
            </div>
            {(previewText || role?.sample) && (
              <p className="mt-2.5 border-t border-white/[0.06] pt-2.5 text-[11px] italic leading-relaxed text-ink-secondary">“{previewText || role?.sample || FALLBACK_SAMPLE}”</p>
            )}
          </section>

          <section className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onHandsFree(true)} aria-pressed={handsFree} className={`tap-press rounded-[16px] border px-3 py-3 text-left ${handsFree ? "border-brand-soft/40 bg-brand-soft/10" : "border-white/[0.06] bg-white/[0.025]"}`}>
              <div className={`text-[11.5px] font-semibold ${handsFree ? "text-brand-soft" : "text-ink-primary"}`}>Свободные руки</div>
              <div className="mt-1 text-[10px] leading-snug text-ink-tertiary">Просто говори. Пауза → он отвечает.</div>
            </button>
            <button type="button" onClick={() => onHandsFree(false)} aria-pressed={!handsFree} className={`tap-press rounded-[16px] border px-3 py-3 text-left ${!handsFree ? "border-brand-soft/40 bg-brand-soft/10" : "border-white/[0.06] bg-white/[0.025]"}`}>
              <div className={`text-[11.5px] font-semibold ${!handsFree ? "text-brand-soft" : "text-ink-primary"}`}>Держать кнопку</div>
              <div className="mt-1 text-[10px] leading-snug text-ink-tertiary">Зажми микрофон, говори, отпусти.</div>
            </button>
          </section>

          <div className="mt-3 flex items-start gap-2 rounded-[16px] border border-[#E5A44A]/20 bg-[#E5A44A]/[0.07] px-3 py-2.5 text-[10.5px] leading-relaxed text-[#E9C286]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span>{role?.warning ?? FALLBACK_WARNING}</span>
          </div>
          {error && <div className="mt-3 rounded-[14px] border border-brand-danger/25 bg-brand-danger/10 px-3 py-2 text-[11px] leading-relaxed text-brand-danger" role="alert">{error}</div>}
          <p className="mt-3 text-center text-[10px] leading-relaxed text-ink-tertiary">Учитель отвечает голосом через твой микрофон и колонки. Разговор сохранится в истории чатов.</p>
        </div>
      </div>

      <footer className="relative z-10 shrink-0 border-t border-white/[0.06] bg-[#080b0a]/90 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[420px]">
          <button type="button" onClick={onStart} disabled={starting} className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[18px] bg-gradient-to-r from-[#F05236] via-[#FF6642] to-[#FF8A55] text-[15px] font-bold text-[#1C0905] shadow-[0_18px_45px_-18px_rgba(255,95,58,0.8)] transition-transform active:scale-[0.99] disabled:opacity-60">
            {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" strokeWidth={2} />}
            {starting ? "Включаем микрофон..." : "Начать разговор"}
          </button>
        </div>
      </footer>
    </div>
  );
}

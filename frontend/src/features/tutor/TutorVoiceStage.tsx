import { ArrowLeft, Loader2, Mic, PhoneOff, RotateCcw, Volume2 } from "lucide-react";
import { TutorAvatar3D } from "./TutorAvatar3D";
import { VoiceWaveform } from "./VoiceWaveform";

type CallStatus = "idle" | "listening" | "thinking" | "speaking";
interface Caption { role: "user" | "assistant"; text: string }

interface TutorVoiceStageProps {
  status: CallStatus;
  handsFree: boolean;
  captions: Caption[];
  mood: string;
  gesture: string;
  gestureKey: number;
  level: number;
  anger: number;
  error: string | null;
  needsTap: boolean;
  onOrbDown: () => void;
  onOrbUp: () => void;
  onOrbClick: () => void;
  onEnd: () => void;
  onEnableAudio: () => void;
}

export function TutorVoiceStage({
  status, handsFree, captions, mood, gesture, gestureKey, level, anger, error, needsTap,
  onOrbDown, onOrbUp, onOrbClick, onEnd, onEnableAudio,
}: TutorVoiceStageProps) {
  const statusLabel = status === "listening" ? "Слушаю..." : status === "thinking" ? "Думает..." : status === "speaking" ? "Говорит..." : handsFree ? "Твой ход" : "Зажми и говори";
  const statusColor = status === "listening" ? "text-brand-soft" : status === "speaking" ? "text-[#FF805A]" : "text-ink-secondary";
  const last = captions.slice(-2);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-[#070a09]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_36%,rgba(240,75,54,0.28),transparent_60%)]" />
      <header className="relative z-10 flex shrink-0 items-center gap-3 px-4 pb-2 pt-4">
        <button type="button" onClick={onEnd} aria-label="Завершить голосовой урок" className="tap-press flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-white/[0.06]">
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[15px] font-semibold text-ink-primary">Злой учитель</h2>
          <p className="truncate text-[10px] text-ink-tertiary">Голосовой урок · {handsFree ? "свободные руки" : "держи кнопку"}</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full text-[#FF8A66]"><span className="h-2 w-2 rounded-full bg-[#FF5A3D] shadow-[0_0_12px_2px_rgba(255,90,61,0.8)]" /></span>
      </header>

      <div className="no-scrollbar relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col">
          <div className="relative mx-auto mt-1 h-[272px] w-full max-w-[370px] shrink-0">
            <div aria-hidden="true" className={`absolute left-1/2 top-1/2 h-[230px] w-[290px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-500 ${status === "speaking" ? "bg-[#FF5A3D]/30" : status === "listening" ? "bg-brand-soft/15" : "bg-[#FF5A3D]/15"}`} />
            {status === "listening" && <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-[240px] w-[240px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand-soft/25 transition-transform duration-150" style={{ transform: `translate(-50%, -50%) scale(${1 + level * 0.14})` }} />}
            <TutorAvatar3D mood={mood} speaking={status === "speaking"} gesture={gesture} gestureKey={gestureKey} anger={anger} className="relative h-full w-full" />
          </div>

          <div className="shrink-0 text-center">
            <div className={`inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/25 px-3.5 py-1.5 text-[11px] font-medium ${statusColor}`}>
              {status === "thinking" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className={`h-1.5 w-1.5 rounded-full ${status === "listening" ? "animate-pulse bg-brand-soft" : status === "speaking" ? "bg-[#FF6A3D]" : "bg-ink-tertiary"}`} />}
              {statusLabel}
            </div>
            <div className="mt-1.5 flex justify-center">
              <VoiceWaveform active={status === "listening" || status === "speaking"} speaking={status === "speaking"} level={level} />
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-1.5" aria-label={`Уровень ярости ${anger} из 5`}>
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-tertiary">Ярость</span>
              {Array.from({ length: 5 }).map((_, index) => (
                <span key={index} className={`h-1.5 w-4 rounded-full transition-colors duration-300 ${index < anger ? "bg-[#FF5A3D]" : "bg-white/10"}`} />
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {last.length === 0 && <p className="rounded-[18px] border border-white/[0.06] bg-white/[0.025] px-4 py-4 text-center text-[11px] leading-relaxed text-ink-tertiary">Скажи что-нибудь по-английски. Учитель ответит голосом, исправит ошибки и задаст следующий вопрос.</p>}
            {last.map((item, index) => (
              <div key={`${captions.length}-${index}`} className={`rounded-[18px] border px-3.5 py-2.5 ${item.role === "assistant" ? "border-[#FF5A3D]/20 bg-[#1b110e]/80" : "ml-6 border-brand-soft/20 bg-[#12231c]/80"}`}>
                <div className={`mb-1 font-mono text-[8.5px] font-semibold uppercase tracking-[0.16em] ${item.role === "assistant" ? "text-[#FF8A66]" : "text-brand-soft"}`}>{item.role === "assistant" ? "Учитель" : "Ты"}</div>
                <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink-primary">{item.text}</p>
              </div>
            ))}
            {status === "thinking" && <p className="animate-pulse text-center text-[11px] text-ink-tertiary">Распознаём твою фразу и готовим ответ...</p>}
          </div>

          {error && <div className="mt-3 rounded-[14px] border border-brand-danger/25 bg-brand-danger/10 px-3 py-2 text-[11px] leading-relaxed text-brand-danger" role="alert">{error}</div>}
          {needsTap && <button type="button" onClick={onEnableAudio} className="mx-auto mt-3 inline-flex h-10 items-center gap-2 rounded-full border border-[#FF5A3D]/30 bg-[#FF5A3D]/10 px-4 text-[11px] font-medium text-[#FF9A78]"><Volume2 className="h-4 w-4" /> Включить звук учителя</button>}
          <div className="h-4 shrink-0" />
        </div>
      </div>

      <footer className="relative z-10 shrink-0 border-t border-white/[0.06] bg-[#070a09]/90 px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[380px] items-center justify-center gap-7">
          <button
            type="button"
            onPointerDown={onOrbDown}
            onPointerUp={onOrbUp}
            onPointerLeave={onOrbUp}
            onClick={onOrbClick}
            aria-label={status === "listening" ? "Остановить и отправить" : status === "speaking" ? "Прервать учителя" : "Говорить"}
            className={`tap-press touch-none relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-2 transition-all ${status === "listening" ? "border-[#FF8A66] bg-[#FF5A3D] text-[#180805] shadow-[0_0_0_8px_rgba(255,90,61,0.16),0_16px_35px_-14px_rgba(255,90,61,0.9)]" : "border-[#FF5A3D]/35 bg-[#22130f] text-[#FF8A66]"}`}
          >
            {status === "thinking" ? <Loader2 className="h-7 w-7 animate-spin" /> : status === "listening" ? <Mic className="h-7 w-7" strokeWidth={2} /> : status === "speaking" ? <RotateCcw className="h-6 w-6" strokeWidth={2} /> : <Mic className="h-7 w-7" strokeWidth={1.9} />}
          </button>
          <button type="button" onClick={onEnd} aria-label="Завершить разговор" className="tap-press flex h-[56px] w-[56px] items-center justify-center rounded-full border border-brand-danger/30 bg-brand-danger/15 text-brand-danger transition-colors hover:bg-brand-danger/25">
            <PhoneOff className="h-5 w-5" strokeWidth={1.9} />
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-tertiary">
          {status === "speaking" ? "Нажми микрофон, чтобы перебить и сказать снова" : status === "listening" ? (handsFree ? "Говори — пауза отправит фразу учителю" : "Отпусти кнопку, чтобы отправить") : handsFree ? "Слушаю..." : "Зажми микрофон и говори"}
        </p>
      </footer>
    </div>
  );
}

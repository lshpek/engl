# ENGINEERING RULES (STRICT MODE)

1. МОДУЛЬНОСТЬ И ЛИМИТ СТРОК:
   - Ни один файл не должен превышать 250 строк (жёсткий потолок — 300).
   - Backend: `app/api/` -> `app/services/` -> `app/repositories/` -> `app/models/` -> `app/schemas/` -> `app/prompts/`.
   - Frontend: `src/features/<module>/` + `src/shared/`.

2. ПОЛНОТА И КАЧЕСТВО КОДА:
   - Всегда полные файлы без заглушек и TODO вместо логики.
   - Python type hints + Pydantic v2; TypeScript `strict: true`, запрет `any`.
   - Запрещены блокирующие I/O вызовы внутри `async def`.

3. ИНВАРИАНТЫ ПРОЕКТА:
   - SQLite: `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`, `synchronous = NORMAL`.
   - FSRS: строго `py-fsrs` v6, даты строго в UTC, append-only `fsrs_review_logs`.
   - Android PWA аудио: `MediaRecorder.isTypeSupported()`, `autoGainControl: false`, разблокировка `AudioContext` по клику, серверная нормализация через `ffmpeg`.
   - Web Push: `display: standalone`, подписка по клику, гарантированный `showNotification()` в `sw.js`.
   - AI-рантайм: State Machine с ре-инъекцией CEFR на каждом ходу, Structured Output, `thinking_level="low"`.

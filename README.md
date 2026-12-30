# LexiQuest / Bringl PWA (A1 -> B2)

Личное PWA-приложение для изучения английского языка: ежедневный план, слова, чтение со звуком, произношение, разговор и пересказ.

## Структура
- `backend/` — FastAPI + async SQLAlchemy 2.0 + SQLite (WAL) + Alembic
- `frontend/` — Vite + React + TypeScript (strict) + Tailwind CSS + vite-plugin-pwa
- `scripts/` — `check_all.ps1`, `run_volume_4500.ps1`, `verify_stage3_pwa.ps1`
- `RULES.md` — инженерные правила проекта

## Уровни, диагностика и маршрут 365
- Ступени и разделы словаря: **A1 -> A2 -> B1 -> B2** (A0 остался только базовой диагностической шкалой placement и в курс не применяется).
- Диагностика уровня: `GET /api/v1/placement/questions` (40 вопросов) и `POST /api/v1/placement/submit`.
- Годовой план: `GET /api/v1/courses/roadmap-365` (5 фаз, 52 недели, Four Strands 25/25/25/25, ссылки на USA Learns, BBC Learning English, British Council, VOA).
- Каталог курсов и видео: `backend/app/data/course_catalog.json` · API: `/api/v1/courses/overview`, `/api/v1/courses/videos/{video_id}/watched`.

## Контент и масштабирование
- Встроенный каталог (`backend/app/data/content_pack.jsonl`): **62 юнита, 5250 записей**, автосид при старте через `lifespan` с сохранением `fsrs_cards` и `fsrs_review_logs`.
- Уровни: A1 — 1050, A2 — 1346, B1 — 2242, B2 — 612. Источники: NGSL 1.2, NGSL-S 1.2, SUBTLEX-US (частоты), открытые CC BY 4.0 EnglishCue phrasal verbs и collocations, отдельный слой американского сленга (119 уникальных единиц; повторы с обычными словами и фразами не дублируются).
- Разделы словаря: сверху переключатели **Всё / Слова / Фразы / Сленг**, внутри — уровни **A1 / A2 / B1 / B2**. Фильтрация идёт на сервере (`unit_type` в `/api/v1/vault/lexicon`), внутри уровня порядок по общему `freq_rank` (сначала самые частые).
- Метод слов: **FSRS v6 + «Умная тренировка»** — адаптивные вопросы с выбором перевода/слова, контекстным вводом, мгновенной обратной связью и возвратом ошибок в конец подхода. Верный ответ идёт в FSRS как `Good`, ошибка — как `Again`; ручные карточки с самооценкой остались дополнительным режимом. Подробнее: `docs/learning-method.md`.
- Настройки обучения открываются по иконке ползунков в шапке «Сегодня» или «Практики» (без отдельной вкладки): уровень A1–B2, новых слов в день 5–40, цель удержания памяти 80–95%, вопросов за тренировку 10–30, автозвук и слепой режим карточек. Лимит слов и retention синхронизируются с реальным FSRS-профилем.
- Обновление/дозагрузка: `.\scripts\run_volume_4500.ps1` (бэкап → NGSL/NGSL-S/SUBTLEX-US → LLM-обогащение с чекпоинтами по источникам → глобальный рейтинг → пак + SQLite). Скрипт поддерживает `-DryRun` и `-Scope words|phrases|slang|all`.
- Проверка покрытия: `.\.venv\Scripts\python.exe scripts\pipeline\content_report.py --strict` (и `--require-volume` для порога 4 500).

## Нейросети и приёмка
- Чат, проверка произношения и озвучка работают через PlusVibeAPI (`https://plusvibeapi.ru/v1`); ключ хранится только в `backend/.env`.
- Полная приёмка: `powershell -ExecutionPolicy Bypass -File .\scripts\verify_stage3_pwa.ps1`.

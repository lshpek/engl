# LexiQuest PWA (A0/A1 -> B2/C1)

Личное PWA-приложение для изучения английского языка: ежедневный план, слова, чтение со звуком, произношение, разговор и пересказ.

## Структура
- `backend/` — FastAPI + async SQLAlchemy 2.0 + SQLite (WAL) + Alembic
- `frontend/` — Vite + React + TypeScript (strict) + Tailwind CSS + vite-plugin-pwa
- `RULES.md` — инженерные правила проекта

## Курсы · маршрут до B2

Вкладка **«Курсы»** в нижней навигации: лестница A1 → A2 → B1 → B2, недельный ритм,
подборка бесплатных курсов (USA Learns, BBC Learning English, British Council, VOA, ELLLO,
Cambridge English, TED), методика и подборка видео.

- Видео открываются онлайн в плеере приложения (`youtube-nocookie.com/embed`), не
  скачиваются и не попадают в PWA-кэш. Без интернета показывается понятное состояние.
- Подбор видео учитывает текущую тему, её направление, уровень и историю
  просмотров. Отметка «Просмотрено» хранится в SQLite и меняет следующую рекомендацию.
- Каталог: `backend/app/data/course_catalog.json` · API: `/api/v1/courses/overview`,
  `/api/v1/courses/videos/{video_id}/watched` · тесты: `backend/tests/test_courses.py`.
- Методика, источники и правила поддержки каталога: `docs/curriculum-stack.md`.

## Нейросети

Чат, проверка произношения и озвучка работают через PlusVibeAPI (`https://plusvibeapi.ru/v1`).
Ключ хранится в `backend/.env` и не попадает в репозиторий. Основная модель — бесплатный
DeepSeek V4 Flash с отключёнными размышлениями, резерв — GPT-6 Luna; дороже Luna не
используется ничего. Модели под задачи, цены и замеры: [`docs/ai-models.md`](docs/ai-models.md).
Аудио: Whisper Large v3 Turbo для STT, Edge TTS как основной канал и GPT-4o mini TTS как резерв.

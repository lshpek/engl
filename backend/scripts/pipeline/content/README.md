# Bringl Core English Pack

Встроенный образовательный контент для Bringl. Пак собирается из курируемых
JSON-юнитов и автоматически применяется к `app.db` при старте бэкенда.

## Что внутри

- 14 юнитов: A1 × 3, A2 × 3, B1 × 5, B2 × 2, C1 × 1.
- 149 записей: фразовые глаголы, редукции (spoken only), разговорные чанки,
  каузативность и оценка, анти-калька-коллокации, ложные друзья, контрастные
  пары, академические коллокации, идиомы.
- Пять слоёв: NGSL 1.2, NGSL-Spoken 1.2, SUBTLEX-US, PHaVE List и
  Academic Collocation List / корпусные коллокации.
- У каждой записи: `chunk_en`, `chunk_ru`, `cloze_sentence_en` с `___`,
  `cloze_target`, `sentence_ru`, `usage_tip_ru`, `register`, `slot_pattern`,
  `situation_tags`, `contrasts`, `source_layers` и `freq_rank`.

Сырые чужие списки в репозиторий не копируются. В `frequency_ranks.json`
лежит только производный снимок рангов для 149 отобранных единиц. Все
примеры, переводы и подсказки написаны для Bringl.

## Команды

Из `backend/`:

```powershell
# только пересчитать частотные ранги (скачивает NGSL/NGSL-S/SUBTLEX)
.\.venv\Scripts\python.exe scripts\pipeline\refresh_frequency_ranks.py

# проверить исходники и собрать app/data/content_pack.jsonl
.\.venv\Scripts\python.exe scripts\pipeline\build_and_embed_content.py

# собрать пак и сразу применить его к data/app.db
.\.venv\Scripts\python.exe scripts\pipeline\build_and_embed_content.py --embed-now

# только валидация, без записи
.\.venv\Scripts\python.exe scripts\pipeline\build_and_embed_content.py --check

# тесты контента и автосида
.\.venv\Scripts\python.exe -m pytest -q tests\test_content_pack_auto_seed.py tests\test_content_pack_settings_activation.py
```

## Как работает автоматизация

`app.main.lifespan` вызывает `auto_seed_content()` через `asyncio.to_thread`.
Сервис читает `app/data/content_pack.jsonl`, проверяет `content_pack_version`
и sha256, затем в одной транзакции делает upsert юнитов и записей по
стабильному `content_key`. Перед вставкой через `PRAGMA table_info`
добавляются только отсутствующие колонки. Существующие `fsrs_cards`,
`fsrs_review_logs`, аудио и прогресс не перезаписываются.

Если карточек у пользователя ещё нет, активируется только первый юнит
текущего CEFR, не больше `daily_new_limit`, с сортировкой по `freq_rank`.
Обычная смена CEFR в настройках делает то же самое через
`profile_settings._activate_active_unit_cards`.

Чтобы выпустить обновление контента, поднимите `content_pack_version` в
`content/meta.json`, пересоберите пак и закоммитьте его вместе с исходниками.
Если версия не изменилась, но содержимое поменялось, автосид всё равно
обнаружит новый sha256 и обновит записи, сохранив их `id`.

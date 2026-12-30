# KALOS

Личное офлайн-приложение для тренировок, питания и прогресса: программы и дневник тренировок,
аналитика тела и силы, дневник КБЖУ с каталогом продуктов и ИИ-помощником (Gemini / OpenRouter
по собственному API-ключу пользователя). Интерфейс на русском языке.

## Стек

- Expo SDK 52, React Native 0.76, React 18.3, TypeScript strict
- `@react-native-async-storage/async-storage` — основная локальная база (единый объект `AppDatabase`)
- `expo-secure-store` — API-ключи AI на Android/iOS (на веб — запасное хранилище AsyncStorage)
- `react-native-svg` — графики; `lucide-react-native` — иконки
- Expo Notifications, Camera, ImagePicker, DocumentPicker, FileSystem, Sharing, Haptics

## Запуск

```powershell
npm install
npm run web        # http://localhost:8081
npm run android    # эмулятор/устройство
npm run typecheck  # tsc --noEmit, должно быть 0 ошибок
npm run export:web # production-сборка веб-версии в dist/
```

Для ИИ-функций нужен собственный ключ Gemini или OpenRouter: «Профиль → Настройки AI».
Без ключа приложение полностью работает офлайн, ИИ-функции просто недоступны.

## Структура

- `App.tsx` — оболочка: загрузка БД, профили, табы, активная тренировка, глобальные модалки
- `src/screens/*` — экраны (Workouts, ActiveWorkout, Analytics, Nutrition, Profiles, Onboarding, Auth)
  с подпапками секций/хуков/стилей
- `src/components/*` — сканер, AI-чат, таймер отдыха, модалки, графики, анимации
- `src/storage/*` — `storageService` (загрузка/сохранение/нормализация, черновики, recovery-снимок),
  `backupService` (экспорт/импорт JSON), `aiKeyStorage`, `notificationService`, фото
- `src/utils/*` — `calculations` (КБЖУ, прогрессия, плато, разминка, блины), `analytics`, `sleepTracker`,
  `deloadEngine`, `jointProtection`, `nutritionAi/*` (Gemini/OpenRouter-клиенты)
- `src/constants/*` — темы (`theme.ts`), программы по умолчанию, каталог продуктов, цитаты
- `src/types/index.ts` — модель данных (`AppDatabase`, `UserProfile`, `WorkoutSessionLog`, …)

## Правила разработки

- Никаких секретов в репозитории: API-ключи вводятся пользователем в приложении.
- Бэкапы пользовательских данных и артефакты сборки (`dist/`, `.backup_*/`, `.moya-backup-*/`)
  в git не попадают (см. `.gitignore`).
- Автотестов и линтера пока нет; обязательная проверка — `npm run typecheck` и ручной/веб-смоук
  затронутых экранов. Для чистой логики (`src/utils/*`) желательно добавлять тесты при доработках.
- Локальные данные нормализуются при загрузке в `storageService.ts`: при изменении схемы
  поднимайте `PERSONALIZATION_VERSION`/версию бэкапа и сохраняйте обратную совместимость импорта.

## Помощник «Хирон» (маскот)

Справа внизу на всех вкладках живёт «Хирон» — огромный бородатый кудрявый грек-олимпиец
(бронзовая кожа, золотой лавровый венец, сапфировая одежда, постамент как у коллекционной фигурки).
Тап открывает мини-диалог с живыми репликами и быстрыми фразами, долгое нажатие (или кнопка
микрофона) включает голосовой ввод. «ИИ-чат →» открывает полный AI-чат. Спрятать можно в
«Профиль → Расширенные → Система → Помощник «Хирон»» (`chuggerEnabled` в `UserPreferences`).

- Логика реплик и ответов: `src/utils/chuggerAssistant.ts` (чистые функции, офлайн).
- Виджет: `src/components/ChuggerAssistant.tsx`, встроен в `App.tsx`.
- Голос: `src/utils/chuggerVoice.ts` (+ `chuggerVoiceManifest.ts`, генерируется скриптом).
  Реплики заранее озвучены мужскими нейросетевыми голосами и обработаны ffmpeg (понижение тона 0.93,
  бас, компрессор, лимитер): 45 клипов — Microsoft neural **ru-RU-DmitryNeural** (edge-tts), ещё 36 —
  локальный **ru_RU-ruslan-medium** (Piper), т.к. edge-сервис упёрся в rate-limit. Итого 81 клип,
  `assets/mascot/voice/chiron_*.mp3`, ~2.8 МБ. Воспроизведение через `expo-av`. Для реплик с цифрами
  на экране числа, а голосом — подготовленная фраза без чисел; совсем без записи остаётся системный TTS.
- Распознавание речи: `src/components/chugger/useChuggerVoice.ts` на `expo-speech-recognition`
  (Android/iOS — системный сервис, web — Web Speech API Chrome), язык `ru-RU`.
- Спрайты: `assets/mascot/chugger_*.png` — `main/idle/hype/party` (512×512),
  `talk_1/talk_2` и `breath_1..4` (256×256), прозрачный фон.
- Исходник и пайплайн: `design/mascot/kalos_chugger.blend`, `design/mascot/build_chugger.py`
  (Blender 5.3, EEVEE; части тела сливаются voxel remesh + smooth в органическую скульптуру),
  `design/mascot/pack_sprites.py` (единый кроп для всех кадров, палитровая PNG-оптимизация),
  `design/mascot/preview.png` — контактный лист.

### Голос: ElevenLabs (опционально)

Владелец может перегенерировать озвучку через ElevenLabs (deep male voice, eleven_multilingual_v2):

```powershell
$env:ELEVENLABS_API_KEY="sk_..."   # ключ не хранится в проекте
python design/mascot/voice/generate_voice_elevenlabs.py   # по умолчанию голос «Marcus»
node design/mascot/voice/build_manifest.cjs                # пересобрать манифест реплик
```

Без ключа скрипт ничего не меняет и подсказывает, что сделать. Текущие mp3 сгенерированы через
edge-tts (`design/mascot/voice/generate_voice.py`, голос ru-RU-DmitryNeural, обработан ffmpeg).
Тексты реплик: `design/mascot/voice/lines.json`.

### Пересборка спрайтов

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup `
  -P design/mascot/build_chugger.py -- "$env:TEMP\kalos-chugger-v3"
python design/mascot/pack_sprites.py "$env:TEMP\kalos-chugger-v3" "$PWD\assets\mascot" "$PWD\design\mascot\preview.png"
```
Высокое разрешение: design/mascot/chiron_hero_1536.png (1536x1536, 256 сэмплов) и
design/mascot/chiron_face_closeup.png (портрет крупным планом). Рендер из сохранённого .blend:
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b design/mascot/kalos_chugger.blend -P design/mascot/render_closeup.py

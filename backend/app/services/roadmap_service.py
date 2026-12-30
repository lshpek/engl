from __future__ import annotations

from app.schemas.roadmap import (
    DailyTemplateBlockOut,
    FreeAnchorOut,
    Roadmap365Response,
    RoadmapPhaseOut,
    StrandAllocationOut,
    RoadmapWeekOut,
)
from app.services.roadmap_weeks import build_52_weeks

ROADMAP_VERSION = "2026.12.30.1"

FOUR_STRANDS: tuple[StrandAllocationOut, ...] = (
    StrandAllocationOut(
        id="input",
        label="Понятный вход (Input)",
        share_pct=25,
        minutes_per_day=12,
        app_activity="Слушать и читать (~95% знакомых слов) + видео",
    ),
    StrandAllocationOut(
        id="output",
        label="Активный выход (Output)",
        share_pct=25,
        minutes_per_day=12,
        app_activity="Разговор (Sparring) + короткие заметки в Блокноте",
    ),
    StrandAllocationOut(
        id="form",
        label="Форма и ошибки (Form)",
        share_pct=25,
        minutes_per_day=12,
        app_activity="FSRS-карточки (чанки + cloze) + заметка по грамматике",
    ),
    StrandAllocationOut(
        id="fluency",
        label="Беглость (Fluency)",
        share_pct=25,
        minutes_per_day=12,
        app_activity="Shadowing + пересказ 30→20→15 сек (аналог 4/3/2)",
    ),
)

DAILY_TEMPLATE: tuple[DailyTemplateBlockOut, ...] = (
    DailyTemplateBlockOut(
        order=1,
        minutes=12,
        strand="form",
        title="FSRS-повторение",
        detail="10–15 минут активного припоминания чанков и разбор трудных слов.",
    ),
    DailyTemplateBlockOut(
        order=2,
        minutes=12,
        strand="input",
        title="Слушать и читать",
        detail="Короткий текст/аудио по уровню + 1 эпизод BBC/VOA без спешки.",
    ),
    DailyTemplateBlockOut(
        order=3,
        minutes=12,
        strand="fluency",
        title="Shadowing и скорость речи",
        detail="Повтор 3 фраз за диктором + 1 быстрый пересказ знакомой истории.",
    ),
    DailyTemplateBlockOut(
        order=4,
        minutes=12,
        strand="output",
        title="Разговор (Sparring)",
        detail="Короткий диалог с целью использовать 3–4 целевых чанка дня.",
    ),
)

ROADMAP_PHASES: tuple[RoadmapPhaseOut, ...] = (
    RoadmapPhaseOut(
        level="A0",
        title="Pre-A1 · Старт с полного нуля",
        day_start=1,
        day_end=45,
        days_count=45,
        daily_minutes=45,
        estimated_hours=34,
        grammar_syllabus=[
            "Алфавит, открытый/закрытый слог и диграфы th/sh/ch/ph",
            "Личные местоимения (I, you, he, she, we, they) и глагол to be",
            "Порядок слов S-V-O, отрицания и простые вопросы",
            "Числа, время (It is / at), цена (How much is it?)",
        ],
        free_anchors=[
            FreeAnchorOut(
                provider="BBC Learning English",
                title="Sounds of English & Basic Grammar Guide",
                url="https://www.bbc.co.uk/learningenglish/english/features/pronunciation",
                role="Фонетика и правила чтения",
            ),
            FreeAnchorOut(
                provider="USA Learns",
                title="1st English Course (старт)",
                url="https://www.usalearns.org/",
                role="Системная база",
            ),
        ],
        milestone_ru="Читаю простые слова вслух, представляюсь и понимаю фразы выживания.",
    ),
    RoadmapPhaseOut(
        level="A1",
        title="Первые уверенные фразы",
        day_start=46,
        day_end=105,
        days_count=60,
        daily_minutes=50,
        estimated_hours=50,
        grammar_syllabus=[
            "Present Simple (he/she + -s), do/does в вопросах и отрицаниях",
            "There is / There are, предлоги времени и места (at/in/on)",
            "Вежливые просьбы (I'd like, Could you), can/can't",
            "Базовые глаголы-операторы: get, take, make, go, do",
        ],
        free_anchors=[
            FreeAnchorOut(
                provider="USA Learns",
                title="1st English Course",
                url="https://www.usalearns.org/",
                role="Основной курс A1",
            ),
            FreeAnchorOut(
                provider="BBC Learning English",
                title="6 Minute Grammar (basic) & Real Easy English",
                url="https://www.bbc.co.uk/learningenglish/",
                role="Грамматика и живые диалоги",
            ),
            FreeAnchorOut(
                provider="VOA Learning English",
                title="Let's Learn English Level 1",
                url="https://learningenglish.voanews.com/",
                role="Медленный американский английский",
            ),
        ],
        milestone_ru="Рассказываю о своём дне (6–8 фраз), заказываю еду и спрашиваю дорогу.",
    ),
    RoadmapPhaseOut(
        level="A2",
        title="Разговорный порог и беглая речь",
        day_start=106,
        day_end=185,
        days_count=80,
        daily_minutes=60,
        estimated_hours=80,
        grammar_syllabus=[
            "Past Simple (правильные и топ неправильных глаголов)",
            "Будущее время: going to / will / Present Continuous",
            "Модальные и эквиваленты (can/could, must/have to, should/ought to, used to)",
            "Разговорные редукции (gonna, wanna, gotta, kinda, lemme)",
        ],
        free_anchors=[
            FreeAnchorOut(
                provider="USA Learns",
                title="2nd English Course",
                url="https://www.usalearns.org/",
                role="Основной курс A2",
            ),
            FreeAnchorOut(
                provider="BBC Learning English",
                title="Tim's Pronunciation Workshop",
                url="https://www.bbc.co.uk/learningenglish/",
                role="Связки и редукции под Shadowing",
            ),
            FreeAnchorOut(
                provider="British Council",
                title="A1–A2 Grammar & Listening",
                url="https://learnenglish.britishcouncil.org/",
                role="Интерактивная практика",
            ),
        ],
        milestone_ru="Понимаю главную мысль коротких эпизодов и держу бытовой диалог без ступора.",
    ),
    RoadmapPhaseOut(
        level="B1",
        title="Самостоятельность и чанки",
        day_start=186,
        day_end=280,
        days_count=95,
        daily_minutes=65,
        estimated_hours=103,
        grammar_syllabus=[
            "Present Perfect vs Past Simple, жизненный опыт и результат",
            "Фразовые глаголы как чанки (figure out, set up, sort out, end up)",
            "Анти-калька коллокации (make a decision, meet a deadline) и контрастные пары",
            "Ложные друзья переводчика (actually, eventually, sensible vs sensitive)",
        ],
        free_anchors=[
            FreeAnchorOut(
                provider="USA Learns",
                title="Practice English & Reading",
                url="https://www.usalearns.org/",
                role="Чтение и аудирование",
            ),
            FreeAnchorOut(
                provider="BBC Learning English",
                title="Lower-Intermediate → Intermediate & 6 Minute Vocabulary",
                url="https://www.bbc.co.uk/learningenglish/",
                role="Системная практика B1",
            ),
        ],
        milestone_ru="Пересказываю 6-минутное аудио и объясняю причины/последствия своими словами.",
    ),
    RoadmapPhaseOut(
        level="B2",
        title="Свободная речь и аргументация",
        day_start=281,
        day_end=365,
        days_count=85,
        daily_minutes=70,
        estimated_hours=99,
        grammar_syllabus=[
            "Conditionals (1/2/3), Passive Voice и Reported Speech",
            "Каузативность и оценка (stem from, account for, viable, counterintuitive)",
            "Дискурсивные маркеры (that said, on the flip side, having said that)",
            "Академические коллокации и аргументация на спонтанном выходе",
        ],
        free_anchors=[
            FreeAnchorOut(
                provider="BBC Learning English",
                title="Upper-Intermediate & News English",
                url="https://www.bbc.co.uk/learningenglish/",
                role="Живые новости и аргументы",
            ),
            FreeAnchorOut(
                provider="British Council",
                title="LearnEnglish B2 Listening & Grammar",
                url="https://learnenglish.britishcouncil.org/",
                role="Закрепление сложных конструкций",
            ),
        ],
        milestone_ru="Спонтанно обсуждаю новости и идеи, отстаиваю позицию и держу темп без паники.",
    ),
)


def build_roadmap_365() -> Roadmap365Response:
    return Roadmap365Response(
        version=ROADMAP_VERSION,
        total_days=sum(p.days_count for p in ROADMAP_PHASES),
        estimated_hours_range="450–600 ч (с учётом внешнего слушания и чтения)",
        daily_minutes_range="30–60 мин/день",
        strands=list(FOUR_STRANDS),
        daily_template=list(DAILY_TEMPLATE),
        phases=list(ROADMAP_PHASES),
        weeks=[RoadmapWeekOut(**w.model_dump()) for w in build_52_weeks(ROADMAP_PHASES)],
    )

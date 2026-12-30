from __future__ import annotations

from dataclasses import dataclass

from app.schemas.placement import PlacementLevel


@dataclass(frozen=True)
class QuestionDef:
    id: str
    level: PlacementLevel
    skill: str
    prompt_ru: str
    prompt_en: str
    options: tuple[str, ...]
    correct_index: int


QUESTIONS: tuple[QuestionDef, ...] = (
    # --- A0 (8) ---
    QuestionDef("p-a0-1", "A0", "phonics", "Как читается 'sh' в слове 'ship'?", "ship", ("/s/", "/ʃ/", "/tʃ/", "/f/"), 1),
    QuestionDef("p-a0-2", "A0", "phonics", "Какая буква немая в слове 'make'?", "make", ("m", "a", "k", "e"), 3),
    QuestionDef("p-a0-3", "A0", "phonics", "Как читается 'ph' в слове 'phone'?", "phone", ("/p/", "/h/", "/f/", "/v/"), 2),
    QuestionDef("p-a0-4", "A0", "survival", "Как вежливо попросить говорить медленнее?", "Could you ___ ?", ("speak more slowly", "go to bed", "pay by card", "turn left"), 0),
    QuestionDef("p-a0-5", "A0", "survival", "Как сказать «Я не понимаю»?", "Sorry, ___ .", ("I no know", "I don't understand", "I am not listen", "I not read"), 1),
    QuestionDef("p-a0-6", "A0", "grammar", "Выбери правильный глагол to be:", "She ___ at home.", ("am", "is", "are", "be"), 1),
    QuestionDef("p-a0-7", "A0", "survival", "Как спросить цену одной вещи?", "___ is this ticket?", ("How many", "How much", "What time", "Where"), 1),
    QuestionDef("p-a0-8", "A0", "time", "Какое слово означает «завтра»?", "See you ___ .", ("yesterday", "morning", "tomorrow", "night"), 2),
    # --- A1 (8) ---
    QuestionDef("p-a1-1", "A1", "grammar", "Закажи кофе вежливо:", "___ a coffee to go, please.", ("I'm want", "I like am", "I'd like", "I wanting"), 2),
    QuestionDef("p-a1-2", "A1", "prepositions", "Предлог со временем на часах:", "I wake up ___ seven o'clock.", ("in", "on", "at", "to"), 2),
    QuestionDef("p-a1-3", "A1", "grammar", "Present Simple для 'he':", "He ___ to the gym.", ("go", "goes", "going", "is go"), 1),
    QuestionDef("p-a1-4", "A1", "prepositions", "Как сказать «оплатить картой»?", "Can I pay ___ card?", ("in", "on", "by", "at"), 2),
    QuestionDef("p-a1-5", "A1", "survival", "Как привлечь внимание прохожего?", "___ , where is the bank?", ("Sorry me", "Excuse me", "Please me", "Thanks me"), 1),
    QuestionDef("p-a1-6", "A1", "prepositions", "После 'listen' перед музыкой нужен:", "I listen ___ music.", ("at", "on", "to", "for"), 2),
    QuestionDef("p-a1-7", "A1", "grammar", "Сказать «здесь есть кафе»:", "___ a good cafe near here.", ("There is", "There are", "It have", "Are there"), 0),
    QuestionDef("p-a1-8", "A1", "prepositions", "Без лишнего предлога:", "The station is ___ to the park.", ("near", "next", "far", "straight"), 1),
    # --- A2 (8) ---
    QuestionDef("p-a2-1", "A2", "modals", "Правило на объекте:", "We ___ wear helmets here.", ("have to", "mustn't to", "ought", "dare"), 0),
    QuestionDef("p-a2-2", "A2", "reductions", "Что значит 'I gotta finish work'?", "I gotta finish work.", ("Я не хочу", "Мне нужно закончить", "Я уже закончил", "Я раньше делал"), 1),
    QuestionDef("p-a2-3", "A2", "reductions", "Полная форма для 'gonna':", "I'm gonna call him.", ("got to", "want to", "going to", "kind of"), 2),
    QuestionDef("p-a2-4", "A2", "modals", "Привычка в прошлом:", "I ___ live near the park.", ("used to", "get used", "use", "am used"), 0),
    QuestionDef("p-a2-5", "A2", "modals", "Вежливая просьба:", "___ you speak a bit louder?", ("Must", "Could", "Shall", "Need"), 1),
    QuestionDef("p-a2-6", "A2", "chunks", "Как сказать «ладно, справедливо»?", "Busy tonight? ___ .", ("Fair enough", "That said", "Run that by me", "I'd rather"), 0),
    QuestionDef("p-a2-7", "A2", "chunks", "Реакция «это логично»:", "Ah, ___ !", ("that makes sense", "sounds fair", "on the flip side", "to be fair"), 0),
    QuestionDef("p-a2-8", "A2", "modals", "«Нам не разрешено здесь парковаться»:", "We are not ___ park here.", ("able", "supposed", "allowed to", "used to"), 2),
    # --- B1 (8) ---
    QuestionDef("p-b1-1", "B1", "phrasal", "«Разобраться, понять»:", "I can't ___ how this router works.", ("call off", "figure out", "run out of", "give up"), 1),
    QuestionDef("p-b1-2", "B1", "collocation", "Устойчивая связка с 'deadline':", "We worked late to ___ the deadline.", ("do", "make", "meet", "reach"), 2),
    QuestionDef("p-b1-3", "B1", "false_friends", "Что значит 'actually'?", "Actually, it is at eleven.", ("актуально", "на самом деле", "возможно", "аккуратно"), 1),
    QuestionDef("p-b1-4", "B1", "contrasts", "Сказать КОМУ-то что-то:", "Can you ___ me the truth?", ("say", "tell", "speak", "talk"), 1),
    QuestionDef("p-b1-5", "B1", "contrasts", "Напомнить другому человеку:", "Please ___ me to call him.", ("remember", "remind", "recall", "memorize"), 1),
    QuestionDef("p-b1-6", "B1", "phrasal", "«Отменить мероприятие»:", "They had to ___ the picnic.", ("put off", "call off", "set up", "wrap up"), 1),
    QuestionDef("p-b1-7", "B1", "collocation", "«Взять на себя ответственность»:", "Someone must ___ responsibility.", ("do", "make", "take", "raise"), 2),
    QuestionDef("p-b1-8", "B1", "false_friends", "Что значит 'sensible'?", "A sensible decision.", ("чувствительный", "разумный", "сенсационный", "секретный"), 1),
    # --- B2 (8) ---
    QuestionDef("p-b2-1", "B2", "evaluation", "«Противоречащий интуиции»:", "The result was ___ .", ("negligible", "plausible", "counterintuitive", "marginal"), 2),
    QuestionDef("p-b2-2", "B2", "academic", "Академическая связка «оценить влияние»:", "Aim to ___ the impact.", ("assess", "make", "do", "rise"), 0),
    QuestionDef("p-b2-3", "B2", "causative", "«Дать обратный эффект»:", "The clever ad ___ on them.", ("backfired", "triggered", "accounted", "stemmed"), 0),
    QuestionDef("p-b2-4", "B2", "evaluation", "«Пренебрежимо малый»:", "The fee is ___ compared to savings.", ("substantial", "viable", "negligible", "inevitable"), 2),
    QuestionDef("p-b2-5", "B2", "causative", "«Проистекать из»:", "The bug ___ a bad assumption.", ("stems from", "boils down to", "accounts for", "rules out"), 0),
    QuestionDef("p-b2-6", "B2", "phrasal", "«Сузить круг вариантов»:", "Let's ___ the list to three.", ("double down on", "narrow down", "catch up on", "fall behind"), 1),
    QuestionDef("p-b2-7", "B2", "academic", "«Прийти к консенсусу»:", "The team ___ a consensus.", ("made", "did", "reached", "raised"), 2),
    QuestionDef("p-b2-8", "B2", "chunks", "«С другой стороны (разг.)»:", "___ , it saves two hours.", ("On the flip side", "Insofar as", "By no means", "At odds with"), 0),
)

export const PLACEMENT_SKILL_LABELS: Record<string, string> = {
  phonics: "Фонетика",
  survival: "Выживание",
  grammar: "Грамматика",
  time: "Время",
  prepositions: "Предлоги",
  modals: "Модальные",
  reductions: "Редукции",
  chunks: "Чанки",
  phrasal: "Фразовые",
  collocation: "Коллокации",
  false_friends: "Ложные друзья",
  contrasts: "Пары слов",
  evaluation: "Оценка",
  academic: "Академ. стиль",
  causative: "Причина/следствие",
};

export function placementSkillLabel(skill: string): string {
  return PLACEMENT_SKILL_LABELS[skill] ?? skill;
}

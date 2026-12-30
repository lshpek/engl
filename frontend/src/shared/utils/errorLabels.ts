const ERROR_CATEGORY_LABEL: Record<string, string> = {
  tense: "Время глагола",
  article: "Артикль",
  preposition: "Предлог",
  vocab: "Выбор слова",
  word_order: "Порядок слов",
  collocation: "Сочетание слов",
  register: "Стиль речи",
};

export function errorCategoryLabel(value: string): string {
  return ERROR_CATEGORY_LABEL[value] ?? "Точнее";
}

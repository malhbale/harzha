type PublicationState = {
  published: boolean;
  activeCount: number;
  editing: boolean;
  dirty: { design: boolean; settings: boolean; categories?: boolean; inventory?: boolean };
};

export function publicationBlocker({ published, activeCount, dirty, editing }: PublicationState) {
  if (editing) return {
    section: "inventory", action: "Вернуться к товару",
    message: "Завершите редактирование товара, чтобы изменить видимость магазина.",
  } as const;
  if (published) return;
  if (!activeCount) return {
    section: "inventory", action: "Перейти к товарам",
    message: "Добавьте хотя бы один товар и включите «Показывать на витрине».",
  } as const;
  if (dirty.inventory) return {
    section: "inventory", action: "Открыть товары",
    message: "Перенесите выбранные товары или снимите выбор перед публикацией.",
  } as const;
  if (dirty.categories) return {
    section: "categories", action: "Открыть категории",
    message: "Сохраните или отмените изменения в категориях перед публикацией.",
  } as const;
  if (dirty.design) return {
    section: "design", action: "Открыть конструктор",
    message: "Сохраните или отмените изменения в конструкторе перед публикацией.",
  } as const;
  if (dirty.settings) return {
    section: "settings", action: "Открыть настройки",
    message: "Сохраните или отмените изменения в настройках перед публикацией.",
  } as const;
}

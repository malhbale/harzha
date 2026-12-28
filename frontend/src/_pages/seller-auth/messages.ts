import { migrationRequired, unavailable } from "@/entities/seller";

export const messages = {
  migration: migrationRequired,
  unavailable,
  taken: "Этот ник уже занят. Если магазин ваш, войдите.",
  invalid: "Неверный ник или пароль.",
  format: "Проверьте ник Instagram и пароль. Пароль должен содержать от 10 до 128 символов.",
  limit: "Слишком много попыток. Попробуйте позже."
};
export type Failure = keyof typeof messages;

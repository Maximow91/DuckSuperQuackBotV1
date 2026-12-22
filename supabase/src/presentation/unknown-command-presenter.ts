export const unknownCommandPresenter = {
  commandList(): string {
    return [
      "Рад буду помочь, выбери команду:",
      "/convert <сумма> <из валюты> <в валюту> — конвертация, например /convert 100 USD EUR",
      "/weather <город> — погода сейчас, например /weather Минск",
      "/duck — случайная утка",
      "/joke [категория] — шутка, например /joke programming",
      "/dog — случайное фото собаки",
      "/translate <текст> — перевод с русского на английский, например /translate Привет, как дела?",
    ].join("\n");
  },
};

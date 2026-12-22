export const startPresenter = {
  greeting(firstName: string | null): string {
    const greeting = firstName ? `👋 Привет, ${firstName}!` : "👋 Привет!";

    return [
      `${greeting} Я умею конвертировать валюты, показывать погоду, присылать фото уток и собак, шутить и переводить с русского на английский.`,
      "Попробуй, например:",
      "/convert 100 USD EUR",
      "/weather Минск",
      "/duck",
      "/joke programming",
      "/dog",
      "/translate Привет, как дела?",
    ].join("\n");
  },
};

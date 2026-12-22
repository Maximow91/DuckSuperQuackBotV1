export const getDogPhotoPresenter = {
  unavailable(): string {
    return "⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.";
  },

  photoNotSent(): string {
    return "⚠️ Не получилось отправить фото, попробуй ещё раз.";
  },
};

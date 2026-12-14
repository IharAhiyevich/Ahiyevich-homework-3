// Texts of /dog: the caption under the photo, errors and the format hint.

// What showDogUseCase got. Declared next to the presenter while the use case imports it
// (temporary exception application → presentation, AGENTS.md)
export type ShowDogResult =
    | {status: "ok"; imageUrl: string; breed: string | null}
    | {status: "invalid-request"}
    | {status: "breed-not-found"; breed: string}
    | {status: "unavailable"}
    | {status: "photo-not-sent"};

const FORMAT_HINT = "Формат: /dog или /dog <порода>\n"
    + "Например: /dog husky или /dog hound afghan\n"
    + "Породы: https://dog.ceo/dog-api/breeds-list";

export const showDogPresenter = {
    // For "ok" the reply is the photo and this is its caption; without a known breed — undefined (no caption)
    present(result: ShowDogResult): string | undefined {
        switch (result.status) {
            case "ok":
                return result.breed ? `🐶 ${result.breed}` : undefined;
            case "invalid-request":
                return `🤔 Не понял запрос.\n${FORMAT_HINT}`;
            case "breed-not-found":
                return `❌ Не нашёл породу «${result.breed}».\n${FORMAT_HINT}`;
            case "photo-not-sent":
                return "⚠️ Не получилось отправить фото, попробуй ещё раз.";
            default:
                return "⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.";
        }
    },
};

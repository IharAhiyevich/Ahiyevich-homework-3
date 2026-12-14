// Texts of /joke. The joke itself is shown as is, in the source language (English), without translation.

// What showJokeUseCase got. Declared next to the presenter while the use case imports it
// (temporary exception application → presentation, AGENTS.md)
export type ShowJokeResult =
    | {status: "ok"; joke: {type: "single"; text: string} | {type: "twopart"; setup: string; delivery: string}}
    | {status: "invalid-request"}
    | {status: "category-not-found"; category: string; categories: string[]}
    | {status: "unavailable"};

const FORMAT_HINT = "Формат: /joke или /joke <категория>\nНапример: /joke programming";

export const showJokePresenter = {
    present(result: ShowJokeResult): string {
        switch (result.status) {
            case "ok":
                // Two-part joke: setup, empty line, delivery
                return result.joke.type === "twopart"
                    ? `😄 ${result.joke.setup}\n\n${result.joke.delivery}`
                    : `😄 ${result.joke.text}`;
            case "invalid-request":
                return `🤔 Не понял запрос.\n${FORMAT_HINT}`;
            case "category-not-found":
                return `❌ Не нашёл шуток в категории «${result.category}».\n${FORMAT_HINT}\n`
                    + `Категории: ${result.categories.join(", ")}`;
            default:
                return "⚠️ Сервис шуток сейчас недоступен, попробуй позже.";
        }
    },
};

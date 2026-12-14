// Texts of /fact. The fact itself is shown as is, in English, without translation.

// What showFactUseCase got. Declared next to the presenter while the use case imports it
// (temporary exception application → presentation, AGENTS.md)
export type ShowFactResult = {status: "ok"; text: string} | {status: "unavailable"};

export const showFactPresenter = {
    present(result: ShowFactResult): string {
        switch (result.status) {
            case "ok":
                return `🤓 ${result.text}`;
            default:
                return "⚠️ Сервис фактов сейчас недоступен, попробуй позже.";
        }
    },
};

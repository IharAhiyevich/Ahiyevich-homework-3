import {telegramApiClient} from "../adapters/telegram-api-client.ts";
import {factApiClient} from "../adapters/fact-api-client.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {type ShowFactResult, showFactPresenter} from "../presentation/show-fact-presenter.ts";

export const showFactUseCase = {
    // Words after /fact are ignored by the router
    async execute({chatId}: {chatId: number}): Promise<void> {
        const result = await this.getFact();
        await telegramApiClient.sendMessage(chatId, showFactPresenter.present(result));
    },

    async getFact(): Promise<ShowFactResult> {
        const fact = await factApiClient.getRandomFact();
        if (fact.status !== "ok") return {status: "unavailable"};

        return {status: "ok", text: fact.text};
    },
};

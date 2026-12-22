import {factApiClient} from "../adapters/fact-api-client.ts";
import {replySender} from "./reply-sender.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {type ShowFactResult, showFactPresenter} from "../presentation/show-fact-presenter.ts";

export const showFactUseCase = {
    // Words after /fact are ignored by the router
    async execute({chatId}: {chatId: number}): Promise<void> {
        const result = await this.getFact();
        await replySender.sendText(chatId, showFactPresenter.present(result));
    },

    async getFact(): Promise<ShowFactResult> {
        const fact = await factApiClient.getRandomFact();
        if (fact.status !== "ok") return {status: "unavailable"};

        return {status: "ok", text: fact.text};
    },
};

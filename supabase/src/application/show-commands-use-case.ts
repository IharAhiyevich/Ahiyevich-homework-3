import {telegramApiClient} from "../adapters/telegram-api-client.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {showCommandsPresenter} from "../presentation/show-commands-presenter.ts";

export const showCommandsUseCase = {
    async execute({chatId}: {chatId: number}): Promise<void> {
        await telegramApiClient.sendMessage(chatId, showCommandsPresenter.present());
    },
};

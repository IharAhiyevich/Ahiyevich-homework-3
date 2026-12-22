import {replySender} from "./reply-sender.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {startPresenter} from "../presentation/start-presenter.ts";

export const startUseCase = {
    async execute({chatId, firstName}: {chatId: number; firstName?: string}): Promise<void> {
        await replySender.sendText(chatId, startPresenter.present({firstName}));
    },
};

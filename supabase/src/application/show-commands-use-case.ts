import {replySender} from "./reply-sender.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {showCommandsPresenter} from "../presentation/show-commands-presenter.ts";

export const showCommandsUseCase = {
    // hasText: false for a sticker or a photo. Such a message is not logged, and neither is the reply to it (spec 05, AC-4)
    async execute({chatId, hasText}: {chatId: number; hasText: boolean}): Promise<void> {
        await replySender.sendText(chatId, showCommandsPresenter.present(), {log: hasText});
    },
};

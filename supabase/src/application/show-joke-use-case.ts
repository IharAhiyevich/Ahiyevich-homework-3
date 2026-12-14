import {telegramApiClient} from "../adapters/telegram-api-client.ts";
import {jokeApiClient} from "../adapters/joke-api-client.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {type ShowJokeResult, showJokePresenter} from "../presentation/show-joke-presenter.ts";

// A category is one word of Latin letters. Commas are not allowed: JokeAPI would read "Pun,Spooky" as two categories.
const CATEGORY_PATTERN = /^[a-z]+$/i;

export const showJokeUseCase = {
    // category: everything the user wrote after the command, "" when nothing
    async execute({chatId, category}: {chatId: number; category: string}): Promise<void> {
        const result = await this.getJoke({category});
        await telegramApiClient.sendMessage(chatId, showJokePresenter.present(result));
    },

    async getJoke({category}: {category: string}): Promise<ShowJokeResult> {
        const requested = (category ?? "").trim();

        // Several words ("programming please") — the request format is wrong
        if (/\s/.test(requested)) return {status: "invalid-request"};

        // No category — a joke from any category
        const apiCategory = requested || "Any";
        const notFound: ShowJokeResult = {status: "category-not-found", category: requested, categories: jokeApiClient.categories};

        // Not a word of letters ("foo-bar", "Pun,Spooky") — no such category, the service is not asked
        if (!CATEGORY_PATTERN.test(apiCategory)) return notFound;

        const response = await jokeApiClient.getRandomJoke(apiCategory);

        // Unknown category or a category without safe jokes
        if (response.status === "not-found") return notFound;
        if (response.status !== "ok") return {status: "unavailable"};

        return {status: "ok", joke: response.joke};
    },
};

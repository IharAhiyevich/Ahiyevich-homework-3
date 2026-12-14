import {config} from "../config.ts";

export type Joke = {type: "single"; text: string} | {type: "twopart"; setup: string; delivery: string};

export type JokeResult = {status: "ok"; joke: Joke} | {status: "not-found"} | {status: "unavailable"};

// JokeAPI: free jokes API, no API key required. https://v2.jokeapi.dev
export const jokeApiClient = {
    baseUrl: config.JOKE_API_BASE_URL,
    timeoutMs: 5000,

    // Categories that have jokes in safe mode: shown to the user when a category is not found.
    // "Dark" is left out: with safe-mode JokeAPI never returns a joke from it.
    categories: ["Any", "Misc", "Programming", "Pun", "Spooky", "Christmas"],

    // Code JokeAPI returns (HTTP 400, error: true) both for an unknown category
    // and for a category without safe jokes (e.g. Dark with safe-mode)
    NO_MATCHING_JOKE_CODE: 106,

    // getRandomJoke("Programming") — the category is case-insensitive, "Any" means any category.
    // Always in safe mode (?safe-mode). Returns
    //   {status: "ok", joke: {type: "single", text}} | {status: "ok", joke: {type: "twopart", setup, delivery}}
    //   | {status: "not-found"}    — error: true with code 106
    //   | {status: "unavailable"}  — network, timeout, any other error, unexpected answer
    async getRandomJoke(category: string): Promise<JokeResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/joke/${encodeURIComponent(category)}?safe-mode`,
                {signal: AbortSignal.timeout(this.timeoutMs)},
            );
            const data = await response.json().catch(() => null);

            if (data?.error === true && data.code === this.NO_MATCHING_JOKE_CODE) {
                return {status: "not-found"};
            }

            if (!response.ok || data?.error !== false) {
                console.error("JokeAPI failed:", response.status, data?.code, data?.message);
                return {status: "unavailable"};
            }

            if (data.type === "single" && typeof data.joke === "string") {
                return {status: "ok", joke: {type: "single", text: data.joke}};
            }
            if (data.type === "twopart" && typeof data.setup === "string" && typeof data.delivery === "string") {
                return {status: "ok", joke: {type: "twopart", setup: data.setup, delivery: data.delivery}};
            }

            console.error("JokeAPI failed: unexpected joke type", data.type);
            return {status: "unavailable"};
        } catch (error) {
            console.error("JokeAPI failed:", error instanceof Error ? error.name : error);
            return {status: "unavailable"};
        }
    },
};

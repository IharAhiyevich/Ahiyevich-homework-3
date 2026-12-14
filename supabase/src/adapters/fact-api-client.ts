import {config} from "../config.ts";

export type FactResult = {status: "ok"; text: string} | {status: "unavailable"};

// Useless Facts: free API with random facts, no API key required. https://uselessfacts.jsph.pl
export const factApiClient = {
    baseUrl: config.FACT_API_BASE_URL,
    timeoutMs: 5000,

    // getRandomFact() → {status: "ok", text: "..."} — always in English (without language=en it sometimes answers in German)
    //   | {status: "unavailable"}  — network, timeout, non-2xx (a wrong path is 404 plain text), no "text" field
    async getRandomFact(): Promise<FactResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/facts/random?language=en`,
                {signal: AbortSignal.timeout(this.timeoutMs)},
            );
            if (!response.ok) {
                console.error("Useless Facts failed:", response.status);
                return {status: "unavailable"};
            }

            const data = await response.json().catch(() => null);
            const text = typeof data?.text === "string" ? data.text.trim() : "";
            if (!text) {
                console.error("Useless Facts failed: unexpected response");
                return {status: "unavailable"};
            }

            return {status: "ok", text};
        } catch (error) {
            console.error("Useless Facts failed:", error instanceof Error ? error.name : error);
            return {status: "unavailable"};
        }
    },
};

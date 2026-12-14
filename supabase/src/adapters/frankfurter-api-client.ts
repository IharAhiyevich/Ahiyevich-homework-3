import {config} from "../config.ts";

export type RateResult =
    | {status: "ok"; date: string; rate: number}
    | {status: "unknown-currency"; currency?: string}
    | {status: "unavailable"};

// Frankfurter: free currency exchange rates (ECB data), no API key required. https://frankfurter.dev
export const frankfurterApiClient = {
    baseUrl: config.FRANKFURTER_API_BASE_URL,
    timeoutMs: 5000,

    // getRate("USD", "EUR") → {status: "ok", date: "2026-12-08", rate: 0.8571}
    //   | {status: "unknown-currency", currency?}  — HTTP 422 "invalid currency: XXX"
    //   | {status: "unavailable"}                  — network, timeout, any other answer
    async getRate(from: string, to: string): Promise<RateResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/rate/${encodeURIComponent(from)}/${encodeURIComponent(to)}`,
                {signal: AbortSignal.timeout(this.timeoutMs)},
            );

            if (response.status === 422) {
                const body = await response.json().catch(() => ({}));
                const currency = /invalid currency:\s*(\S+)/i.exec(body.message ?? "")?.[1];
                return {status: "unknown-currency", currency};
            }

            if (!response.ok) {
                console.error("Frankfurter getRate failed:", response.status);
                return {status: "unavailable"};
            }

            const {date, rate} = await response.json();
            if (typeof rate !== "number") {
                console.error("Frankfurter getRate failed: unexpected response");
                return {status: "unavailable"};
            }

            return {status: "ok", date, rate};
        } catch (error) {
            console.error("Frankfurter getRate failed:", error instanceof Error ? error.name : error);
            return {status: "unavailable"};
        }
    },
};

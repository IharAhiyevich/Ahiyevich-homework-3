import {telegramApiClient} from "../adapters/telegram-api-client.ts";
import {frankfurterApiClient} from "../adapters/frankfurter-api-client.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {type ConvertCurrencyResult, convertCurrencyPresenter} from "../presentation/convert-currency-presenter.ts";

const CURRENCY_PATTERN = /^[a-z]{3}$/i;

// Codes in any case, e.g. "usd". Malformed input comes as missing fields or NaN: validity is decided here.
type ConvertInput = {amount?: number; from?: string; to?: string};

export const convertCurrencyUseCase = {
    async execute({chatId, ...input}: {chatId: number} & ConvertInput): Promise<void> {
        const result = await this.convert(input);
        await telegramApiClient.sendMessage(chatId, convertCurrencyPresenter.present(result));
    },

    async convert({amount, from, to}: ConvertInput): Promise<ConvertCurrencyResult> {
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return {status: "invalid-request"};
        if (!CURRENCY_PATTERN.test(from ?? "") || !CURRENCY_PATTERN.test(to ?? "")) return {status: "invalid-request"};

        const request = {amount, from: from!.toUpperCase(), to: to!.toUpperCase()};
        const rate = await frankfurterApiClient.getRate(request.from, request.to);

        if (rate.status === "unknown-currency") {
            return {status: "unknown-currency", currency: rate.currency, from: request.from, to: request.to};
        }
        if (rate.status !== "ok") return {status: "unavailable"};

        return {status: "ok", ...request, converted: request.amount * rate.rate, rate: rate.rate, date: rate.date};
    },
};

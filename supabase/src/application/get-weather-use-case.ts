import {telegramApiClient} from "../adapters/telegram-api-client.ts";
import {weatherApiClient} from "../adapters/weather-api-client.ts";
// Temporary exception application → presentation: the use case takes its reply text from its presenter (AGENTS.md)
import {type GetWeatherResult, getWeatherPresenter} from "../presentation/get-weather-presenter.ts";

export const getWeatherUseCase = {
    // city may consist of several words ("New York")
    async execute({chatId, city}: {chatId: number; city: string}): Promise<void> {
        const result = await this.getWeather({city});
        await telegramApiClient.sendMessage(chatId, getWeatherPresenter.present(result));
    },

    async getWeather({city}: {city: string}): Promise<GetWeatherResult> {
        const cityName = (city ?? "").trim();
        if (!cityName) return {status: "invalid-request"};

        const report = await weatherApiClient.getCurrentWeather(cityName);

        if (report.status === "city-not-found") return {status: "city-not-found", city: cityName};
        if (report.status !== "ok") return {status: "unavailable"};

        return {status: "ok", weather: report.weather};
    },
};

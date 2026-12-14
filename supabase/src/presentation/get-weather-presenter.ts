// Texts of /weather: weather, errors and the format hint.

// What getWeatherUseCase got. Declared next to the presenter while the use case imports it
// (temporary exception application → presentation, AGENTS.md)
export type GetWeatherResult =
    | {
        status: "ok";
        weather: {
            city: string;
            country?: string;
            localTime: string;
            weatherCode: number;
            tempC: number;
            feelsLikeC: number;
            windKph: number;
            humidity: number;
        };
    }
    | {status: "invalid-request"}
    | {status: "city-not-found"; city: string}
    | {status: "unavailable"};

const FORMAT_HINT = "Формат: /weather <город>\nНапример: /weather Минск";

// WMO weather codes from Open-Meteo → description in Russian
const WEATHER_DESCRIPTIONS = new Map<number, string>([
    [0, "Ясно"], [1, "Преимущественно ясно"], [2, "Переменная облачность"], [3, "Пасмурно"],
    [45, "Туман"], [48, "Изморозь"],
    [51, "Слабая морось"], [53, "Морось"], [55, "Сильная морось"],
    [56, "Ледяная морось"], [57, "Сильная ледяная морось"],
    [61, "Небольшой дождь"], [63, "Дождь"], [65, "Сильный дождь"],
    [66, "Ледяной дождь"], [67, "Сильный ледяной дождь"],
    [71, "Небольшой снег"], [73, "Снег"], [75, "Сильный снег"], [77, "Снежная крупа"],
    [80, "Небольшой ливень"], [81, "Ливень"], [82, "Сильный ливень"],
    [85, "Снегопад"], [86, "Сильный снегопад"],
    [95, "Гроза"], [96, "Гроза с градом"], [99, "Сильная гроза с градом"],
]);

export const getWeatherPresenter = {
    present(result: GetWeatherResult): string {
        switch (result.status) {
            case "ok": {
                const weather = result.weather;
                const description = WEATHER_DESCRIPTIONS.get(weather.weatherCode) ?? "Погода";
                const place = weather.country ? `${weather.city}, ${weather.country}` : weather.city;

                return `🌤 ${place} (${weather.localTime.replace("T", " ")})\n`
                    + `${description}, ${weather.tempC}°C (ощущается как ${weather.feelsLikeC}°C)\n`
                    + `Ветер ${weather.windKph} км/ч, влажность ${weather.humidity}%`;
            }
            case "invalid-request":
                return `🤔 Не указан город.\n${FORMAT_HINT}`;
            case "city-not-found":
                return `❌ Не нашёл город «${result.city}».\n${FORMAT_HINT}`;
            default:
                // The reason of the failure is never shown to the user
                return "⚠️ Сервис погоды сейчас недоступен, попробуй позже.";
        }
    },
};

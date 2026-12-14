import {config} from "../config.ts";

export type Weather = {
    city: string;
    country?: string;
    localTime: string;
    weatherCode: number;
    tempC: number;
    feelsLikeC: number;
    windKph: number;
    humidity: number;
};

export type WeatherResult =
    | {status: "ok"; weather: Weather}
    | {status: "city-not-found"}
    | {status: "unavailable"};

// Open-Meteo: free weather API, no API key required. https://open-meteo.com
// First the city coordinates (geocoding), then the current weather at that point.
export const weatherApiClient = {
    geocodingUrl: config.GEOCODING_API_BASE_URL,
    forecastUrl: config.FORECAST_API_BASE_URL,
    timeoutMs: 5000,

    // getCurrentWeather("Минск") →
    //   {status: "ok", weather: {city, country, localTime: "2026-12-09T14:30", weatherCode, tempC, feelsLikeC, windKph, humidity}}
    //   | {status: "city-not-found"}  — geocoding found nothing
    //   | {status: "unavailable"}     — network, timeout, non-2xx, unexpected answer
    async getCurrentWeather(city: string): Promise<WeatherResult> {
        try {
            const geoResponse = await fetch(
                `${this.geocodingUrl}/search?name=${encodeURIComponent(city)}&count=1&language=ru`,
                {signal: AbortSignal.timeout(this.timeoutMs)},
            );
            if (!geoResponse.ok) {
                console.error("Open-Meteo geocoding failed:", geoResponse.status);
                return {status: "unavailable"};
            }

            const place = (await geoResponse.json()).results?.[0];
            if (!place) return {status: "city-not-found"};

            // timezone=auto: current.time comes in the city's local time
            const forecastResponse = await fetch(
                `${this.forecastUrl}/forecast?latitude=${place.latitude}&longitude=${place.longitude}`
                + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code"
                + "&timezone=auto",
                {signal: AbortSignal.timeout(this.timeoutMs)},
            );
            if (!forecastResponse.ok) {
                console.error("Open-Meteo forecast failed:", forecastResponse.status);
                return {status: "unavailable"};
            }

            const current = (await forecastResponse.json()).current;
            if (typeof current?.temperature_2m !== "number") {
                console.error("Open-Meteo forecast failed: unexpected response");
                return {status: "unavailable"};
            }

            return {
                status: "ok",
                weather: {
                    city: place.name,
                    country: place.country,
                    localTime: current.time,
                    weatherCode: current.weather_code,
                    tempC: current.temperature_2m,
                    feelsLikeC: current.apparent_temperature,
                    windKph: current.wind_speed_10m,
                    humidity: current.relative_humidity_2m,
                },
            };
        } catch (error) {
            console.error("Open-Meteo failed:", error instanceof Error ? error.name : error);
            return {status: "unavailable"};
        }
    },
};

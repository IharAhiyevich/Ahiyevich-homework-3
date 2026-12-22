// Single place that reads environment variables. The rest of the code imports `config`.
// In the cloud the values are Supabase secrets (`supabase secrets set`), locally they come from .env and .env.local
// passed to `supabase functions serve --env-file` by the dev script (scripts/dev.ts).
// A required key without a value (absent or empty) stops the function at startup with one error listing every missing key.

const missingRequired: string[] = [];

function readRequired(name: string): string {
    const value = Deno.env.get(name)?.trim();
    if (!value) missingRequired.push(name);
    return value ?? "";
}

function readOptional(name: string, defaultValue: string): string {
    return Deno.env.get(name)?.trim() || defaultValue;
}

export const config = {
    // Telegram (required: the bot cannot work without them). Locally — the token of the separate dev bot.
    TELEGRAM_TOKEN: readRequired("TELEGRAM_TOKEN"),
    WEBHOOK_SECRET: readRequired("WEBHOOK_SECRET"),

    // Public address of the Supabase API: https://<project-id>.supabase.co in the cloud, the tunnel address locally.
    // The webhook is registered on <PUBLIC_URL>/functions/v1/telegram-webhook. Only set-webhook needs it.
    PUBLIC_URL: readOptional("PUBLIC_URL", ""),

    // Database (message log). Supabase itself passes both values to every function, in the cloud and locally.
    // Optional on purpose: without the database the bot still answers, only nothing is saved (spec 05, FR-3).
    SUPABASE_URL: readOptional("SUPABASE_URL", ""),
    SUPABASE_SERVICE_ROLE_KEY: readOptional("SUPABASE_SERVICE_ROLE_KEY", ""),

    // Base addresses of the public APIs (no keys needed). Override only to check how the bot
    // behaves when a service is unavailable, e.g. JOKE_API_BASE_URL=https://v2.jokeapi.dev/broken
    FRANKFURTER_API_BASE_URL: readOptional("FRANKFURTER_API_BASE_URL", "https://api.frankfurter.dev/v2"),
    GEOCODING_API_BASE_URL: readOptional("GEOCODING_API_BASE_URL", "https://geocoding-api.open-meteo.com/v1"),
    FORECAST_API_BASE_URL: readOptional("FORECAST_API_BASE_URL", "https://api.open-meteo.com/v1"),
    JOKE_API_BASE_URL: readOptional("JOKE_API_BASE_URL", "https://v2.jokeapi.dev"),
    DOG_API_BASE_URL: readOptional("DOG_API_BASE_URL", "https://dog.ceo/api"),
    FACT_API_BASE_URL: readOptional("FACT_API_BASE_URL", "https://uselessfacts.jsph.pl/api/v2"),
};

if (missingRequired.length > 0) {
    throw new Error(`Missing config value: ${missingRequired.join(", ")}. Check Supabase secrets or .env`);
}

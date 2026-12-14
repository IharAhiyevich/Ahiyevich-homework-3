// Local development helper behind the `deno task dev:*` tasks (deno.json).
//
//   start      stack → tunnel → functions (hot reload) → webhook, if the tunnel address changed
//   stop       stops the tunnel and the stack
//   tunnel     starts the tunnel (or reuses a running one) and writes PUBLIC_URL to .env.local
//   functions  `supabase functions serve` with .env + .env.local
//   webhook    calls the local set-webhook function
//
// Files: .env — the dev bot secrets (written by hand from .env.example); .env.local — PUBLIC_URL (written here).
// State of a running session lives in supabase/.temp/dev (ignored by git): tunnel pid and log,
// the merged env file for the functions, the last registered webhook address.

const ROOT = new URL("../", import.meta.url).pathname;
const STATE_DIR = `${ROOT}supabase/.temp/dev`;
const TUNNEL_PID_FILE = `${STATE_DIR}/tunnel.pid`;
const TUNNEL_LOG_FILE = `${STATE_DIR}/tunnel.log`;
const FUNCTIONS_ENV_FILE = `${STATE_DIR}/functions.env`;
const WEBHOOK_URL_FILE = `${STATE_DIR}/webhook-url`;

const LOCAL_API_URL = "http://127.0.0.1:54321";
const TUNNEL_URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const REQUIRED_KEYS = ["TELEGRAM_TOKEN", "WEBHOOK_SECRET"];

const commands: Record<string, () => Promise<unknown>> = {start, stop, tunnel, functions, webhook};

const command = commands[Deno.args[0]];
if (!command) {
    console.error(`Usage: scripts/dev.ts ${Object.keys(commands).join("|")}`);
    Deno.exit(1);
}
await command();

async function start() {
    checkEnvFile();
    await run("deno", ["task", "dev:stack:start"]);
    const publicUrl = await tunnel();

    const server = serveFunctions();
    await waitForHealth();
    await waitForTunnel(publicUrl);

    const webhookUrl = `${publicUrl}/functions/v1/telegram-webhook`;
    if (readText(WEBHOOK_URL_FILE) === webhookUrl) {
        console.log(`Webhook is already registered on ${webhookUrl}`);
    } else {
        // A failure here does not stop the functions: the webhook can be registered later with dev:webhook
        await registerWebhook();
    }

    console.log("\nReady: write to the dev bot in Telegram. Ctrl+C stops the functions, `deno task dev:stop` — everything.");
    const status = await server.status;
    Deno.exit(status.code);
}

async function stop() {
    const pid = runningTunnelPid();
    if (pid) {
        Deno.kill(pid, "SIGTERM");
        console.log(`Tunnel stopped (pid ${pid})`);
    }
    removeFile(TUNNEL_PID_FILE);
    await run("deno", ["task", "dev:stack:stop"]);
}

// Returns the public address of the tunnel and keeps PUBLIC_URL in .env.local equal to it
async function tunnel(): Promise<string> {
    Deno.mkdirSync(STATE_DIR, {recursive: true});

    let publicUrl = runningTunnelPid() ? tunnelUrlFromLog() : undefined;
    if (publicUrl) {
        console.log(`Tunnel is already running: ${publicUrl}`);
    } else {
        // A quick tunnel gets a new random address on every start. It runs in the background,
        // detached from this process, so it outlives Ctrl+C; dev:stop kills it by pid.
        const shell = new Deno.Command("sh", {
            args: ["-c", `nohup cloudflared tunnel --no-autoupdate --url ${LOCAL_API_URL} > "${TUNNEL_LOG_FILE}" 2>&1 & echo $!`],
            stdout: "piped",
        });
        const pid = new TextDecoder().decode((await shell.output()).stdout).trim();
        Deno.writeTextFileSync(TUNNEL_PID_FILE, pid);

        publicUrl = await waitFor("tunnel address", () => {
            if (!runningTunnelPid()) {
                // cloudflared exited, e.g. Cloudflare refused a quick tunnel (HTTP 429): show why and stop
                console.error(readText(TUNNEL_LOG_FILE)?.split("\n").slice(-3).join("\n"));
                Deno.exit(1);
            }
            return tunnelUrlFromLog();
        }, 30);
        console.log(`Tunnel started: ${publicUrl}`);
    }

    Deno.writeTextFileSync(
        `${ROOT}.env.local`,
        "# Written by `deno task dev:start` / `dev:tunnel`: the address of the running tunnel. Do not commit.\n"
            + `PUBLIC_URL=${publicUrl}\n`,
    );
    return publicUrl;
}

async function functions() {
    checkEnvFile();
    const status = await serveFunctions().status;
    Deno.exit(status.code);
}

// Calls the local set-webhook function: it reads TELEGRAM_TOKEN, WEBHOOK_SECRET and PUBLIC_URL from its env.
// Right after the start the functions may still be booting, and Telegram may not resolve a fresh tunnel host yet
// ("Failed to resolve host"), so it retries for up to three minutes. Returns whether the webhook is registered.
async function registerWebhook(): Promise<boolean> {
    let answer: {ok?: boolean; webhookUrl?: string; description?: string} | null = null;
    for (let attempt = 1; attempt <= 12; attempt++) {
        const response = await fetch(`${LOCAL_API_URL}/functions/v1/set-webhook`, {method: "POST"}).catch(() => null);
        answer = await response?.json().catch(() => null) ?? null;
        if (answer?.ok) break;

        console.log(`Webhook is not registered yet (${answer?.description ?? "set-webhook is not reachable"}), retrying...`);
        await new Promise((resolve) => setTimeout(resolve, 15000));
    }

    if (!answer?.ok) {
        console.error("Webhook is not registered. Run `deno task dev:webhook` later (dev:functions must be running).");
        return false;
    }

    Deno.mkdirSync(STATE_DIR, {recursive: true});
    Deno.writeTextFileSync(WEBHOOK_URL_FILE, answer.webhookUrl!);
    console.log(`Webhook registered: ${answer.webhookUrl}`);
    return true;
}

async function webhook() {
    if (!await registerWebhook()) Deno.exit(1);
}

// `supabase functions serve` accepts one env file, so .env and .env.local are merged into one
function serveFunctions(): Deno.ChildProcess {
    const merged = [readText(`${ROOT}.env`), readText(`${ROOT}.env.local`)].filter(Boolean).join("\n");
    Deno.mkdirSync(STATE_DIR, {recursive: true});
    Deno.writeTextFileSync(FUNCTIONS_ENV_FILE, merged);

    return new Deno.Command("supabase", {
        args: ["functions", "serve", "--env-file", FUNCTIONS_ENV_FILE],
        cwd: ROOT,
    }).spawn();
}

async function waitForHealth() {
    await waitFor("functions", async () => {
        const response = await fetch(`${LOCAL_API_URL}/functions/v1/health`).catch(() => null);
        await response?.body?.cancel();
        return response?.ok ? true : undefined;
    }, 60);
}

// A fresh quick tunnel host is unknown to DNS for a while. If Telegram asks too early, its resolver caches
// "not found" for minutes, so the webhook is registered only once the host resolves in public DNS
// and the health function answers through the tunnel.
async function waitForTunnel(publicUrl: string) {
    const host = new URL(publicUrl).hostname;
    await waitFor("tunnel host in public DNS", async () => {
        const addresses = await Deno.resolveDns(host, "A", {nameServer: {ipAddr: "1.1.1.1", port: 53}}).catch(() => []);
        return addresses.length > 0 ? true : undefined;
    }, 120);
    await waitFor("health through the tunnel", async () => {
        const response = await fetch(`${publicUrl}/functions/v1/health`).catch(() => null);
        await response?.body?.cancel();
        return response?.ok ? true : undefined;
    }, 60);
}

function checkEnvFile() {
    const env = readText(`${ROOT}.env`) ?? "";
    const missing = REQUIRED_KEYS.filter((key) => !new RegExp(`^${key}=\\S+`, "m").test(env));
    if (missing.length > 0) {
        console.error(`Fill ${missing.join(", ")} in .env (copy .env.example). Locally use the dev bot token.`);
        Deno.exit(1);
    }
}

function runningTunnelPid(): number | undefined {
    const pid = Number(readText(TUNNEL_PID_FILE));
    if (!pid) return undefined;
    try {
        Deno.kill(pid, "SIGCONT"); // a harmless signal: throws if there is no such process
        return pid;
    } catch {
        return undefined;
    }
}

function tunnelUrlFromLog(): string | undefined {
    return readText(TUNNEL_LOG_FILE)?.match(TUNNEL_URL_PATTERN)?.[0];
}

async function run(cmd: string, args: string[]) {
    const status = await new Deno.Command(cmd, {args, cwd: ROOT}).spawn().status;
    if (!status.success) Deno.exit(status.code);
}

async function waitFor<T>(what: string, probe: () => T | undefined | Promise<T | undefined>, seconds: number): Promise<T> {
    for (let i = 0; i < seconds; i++) {
        const value = await probe();
        if (value !== undefined) return value;
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    console.error(`Timed out waiting for ${what}`);
    Deno.exit(1);
}

function readText(path: string): string | undefined {
    try {
        return Deno.readTextFileSync(path).trim();
    } catch {
        return undefined;
    }
}

function removeFile(path: string) {
    try {
        Deno.removeSync(path);
    } catch {
        // already absent
    }
}

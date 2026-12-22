import {createClient, type SupabaseClient} from "npm:@supabase/supabase-js@2.121.0";
import type {Database} from "../../functions/database.types.ts";
import {config} from "../config.ts";

export type Role = "user" | "assistant";

export type NewMessage = {
    chatId: number;
    messageId: number;
    role: Role;
    text: string;
    sentAt: Date;
    // Author from Telegram; absent for the bot's replies
    firstName?: string;
    lastName?: string;
    username?: string;
};

type Author = {firstName: string | null; lastName: string | null; username: string | null};

export type LoggedMessage = Author & {id: number; chatId: number; role: string; text: string; sentAt: string};

export type Dialog = Author & {chatId: number; lastMessage: {role: string; text: string; sentAt: string}};

// PostgREST answers with this code when the offset is beyond the last row
const RANGE_NOT_SATISFIABLE = "PGRST103";

let client: SupabaseClient<Database> | undefined;

// Message log in Postgres: table messages, view dialogs (supabase/migrations). Accessed through supabase-js.
// Like every adapter it never throws: a failure is written to the console and returned as a status.
// retry(false): by default supabase-js repeats failed reads for about 7 seconds; the admin app retries itself.
export const messageLogClient = {
    timeoutMs: 3000,

    // How a photo is kept in the log
    photoText(photoUrl: string): string {
        return `[фото] ${photoUrl}`;
    },

    // Saving the same Telegram message again is not an error: the unique constraint keeps the first row
    async save(message: NewMessage): Promise<{status: "ok"} | {status: "failed"}> {
        try {
            const {error} = await getClient().from("messages").upsert({
                chat_id: message.chatId,
                message_id: message.messageId,
                role: message.role,
                text: message.text,
                sent_at: message.sentAt.toISOString(),
                first_name: message.firstName,
                last_name: message.lastName,
                username: message.username,
            }, {onConflict: "chat_id,message_id", ignoreDuplicates: true});

            if (!error) return {status: "ok"};
            console.error("Message log save failed:", error.code, error.message);
        } catch (error) {
            console.error("Message log save failed:", errorText(error));
        }
        return {status: "failed"};
    },

    // Rows [offset, offset + limit), newest first, and the total number of rows under the same filter
    async getMessages({chatId, offset, limit}: {chatId?: number; offset: number; limit: number}): Promise<
        {status: "ok"; messages: LoggedMessage[]; total: number} | {status: "unavailable"}
    > {
        try {
            let query = getClient().from("messages")
                .select("id, chat_id, role, text, sent_at, first_name, last_name, username", {count: "exact"})
                .order("sent_at", {ascending: false})
                .order("id", {ascending: false})
                .range(offset, offset + limit - 1)
                .retry(false);
            if (chatId !== undefined) query = query.eq("chat_id", chatId);

            const {data, count, error} = await query;

            if (error?.code === RANGE_NOT_SATISFIABLE) return await this.countOnly(chatId);
            if (error || count === null) {
                console.error("Message log getMessages failed:", error?.code, error?.message);
                return {status: "unavailable"};
            }

            const messages = data.map((row) => ({
                id: row.id,
                chatId: row.chat_id,
                role: row.role,
                text: row.text,
                sentAt: row.sent_at,
                ...toAuthor(row),
            }));
            return {status: "ok", messages, total: count};
        } catch (error) {
            console.error("Message log getMessages failed:", errorText(error));
            return {status: "unavailable"};
        }
    },

    // The page is beyond the last one: no rows, only the total
    async countOnly(chatId?: number): Promise<{status: "ok"; messages: []; total: number} | {status: "unavailable"}> {
        let query = getClient().from("messages").select("id", {count: "exact", head: true}).retry(false);
        if (chatId !== undefined) query = query.eq("chat_id", chatId);

        const {count, error} = await query;
        if (error || count === null) {
            console.error("Message log count failed:", error?.code, error?.message);
            return {status: "unavailable"};
        }
        return {status: "ok", messages: [], total: count};
    },

    // One row per dialog, the freshest last message first
    async getDialogs({limit}: {limit: number}): Promise<{status: "ok"; dialogs: Dialog[]} | {status: "unavailable"}> {
        try {
            const {data, error} = await getClient().from("dialogs")
                .select("*")
                .order("last_sent_at", {ascending: false})
                .order("last_message_id", {ascending: false})
                .limit(limit)
                .retry(false);

            if (error) {
                console.error("Message log getDialogs failed:", error.code, error.message);
                return {status: "unavailable"};
            }

            const dialogs = data.map((row) => ({
                chatId: row.chat_id,
                ...toAuthor(row),
                lastMessage: {role: row.last_role, text: row.last_text, sentAt: row.last_sent_at},
            }));
            return {status: "ok", dialogs};
        } catch (error) {
            console.error("Message log getDialogs failed:", errorText(error));
            return {status: "unavailable"};
        }
    },
};

// Created on the first query, not at import: createClient throws on wrong settings, and the bot must start anyway
function getClient(): SupabaseClient<Database> {
    client ??= createClient<Database>(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {persistSession: false, autoRefreshToken: false},
        global: {
            fetch: (input, init) => fetch(input, {...init, signal: AbortSignal.timeout(messageLogClient.timeoutMs)}),
        },
    });
    return client;
}

function toAuthor(row: {first_name: string | null; last_name: string | null; username: string | null}): Author {
    return {firstName: row.first_name, lastName: row.last_name, username: row.username};
}

function errorText(error: unknown): string {
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

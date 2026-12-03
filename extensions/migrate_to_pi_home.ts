/**
 * Переезд pi_dima → pi_home (профиль dima).
 *
 * Код помощника для Димы теперь живёт в общем репозитории rthw/pi_home, профиль `dima`. Старая установка
 * (`pi install git:github.com/rthw/pi_dima`) при обновлении (`pi update`) получает этот файл; при первом старте он
 *   1. клонирует pi_home в ~/.local/share/pi_home/repo (или обновляет клон);
 *   2. заменяет в ~/.pi/agent/settings.json пакет pi_dima на ~/.local/share/pi_home/repo/profiles/dima;
 *   3. просит один раз перезапустить помощника.
 * Файлы Димы (agent_home, ключ DeepSeek, записи) не трогаются. Ничего не получилось (нет сети) — молча, в следующий раз.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const OLD = /^(git:|https?:\/\/|git\+https?:\/\/)?(github\.com\/)?rthw\/pi_dima(\.git)?(@.*)?\/?$/;

function sourceOf(entry: unknown): string {
	if (typeof entry === "string") return entry;
	const src = (entry as { source?: unknown } | null)?.source;
	return typeof src === "string" ? src : "";
}

export interface MigrateOptions {
	env?: NodeJS.ProcessEnv;
	home?: string;
}

/** Возвращает текст для пользователя, если переезд выполнен; undefined — делать нечего или не вышло. */
export async function migrate(opts: MigrateOptions = {}): Promise<string | undefined> {
	const env = opts.env ?? process.env;
	const home = opts.home ?? homedir();
	const agentDir = env.PI_CODING_AGENT_DIR?.trim() || path.join(home, ".pi", "agent");
	const settingsFile = path.join(agentDir, "settings.json");
	if (!existsSync(settingsFile)) return undefined;
	const settings = JSON.parse(readFileSync(settingsFile, "utf8"));
	const packages: unknown[] = Array.isArray(settings.packages) ? settings.packages : [];
	if (!packages.some((e) => OLD.test(sourceOf(e).trim()))) return undefined;

	const url = env.PI_HOME_URL || "https://github.com/rthw/pi_home";
	const ref = env.PI_HOME_REF || "main";
	const clone = env.PI_HOME_CODE_DIR || path.join(home, ".local", "share", "pi_home", "repo");
	if (existsSync(path.join(clone, ".git"))) {
		await run("git", ["-C", clone, "fetch", "-q", "origin", ref], { timeout: 120_000 });
		await run("git", ["-C", clone, "checkout", "-q", "-f", "FETCH_HEAD"], { timeout: 60_000 });
	} else {
		mkdirSync(path.dirname(clone), { recursive: true });
		await run("git", ["clone", "-q", url, clone], { timeout: 300_000 });
		await run("git", ["-C", clone, "checkout", "-q", ref], { timeout: 60_000 });
	}
	const profile = path.join(clone, "profiles", "dima");
	if (!existsSync(path.join(profile, "package.json"))) throw new Error(`в клоне pi_home нет профиля dima: ${profile}`);

	const next = packages.filter((e) => !OLD.test(sourceOf(e).trim()));
	if (!next.some((e) => path.resolve(agentDir, sourceOf(e)) === profile)) next.unshift(profile);
	settings.packages = next;
	writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + "\n");
	return "Помощник переехал в общий репозиторий pi_home (профиль dima). Закройте его (Ctrl+C два раза) и откройте снова командой agent — дальше всё как раньше.";
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", async (_event, ctx) => {
		try {
			const text = await migrate();
			if (text && ctx.hasUI) ctx.ui.notify(text, "info");
		} catch {
			/* нет сети или клон не вышел — попробуем при следующем запуске */
		}
	});
}

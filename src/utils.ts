import { Router, ServerAPI } from "decky-frontend-lib"

export const EXCLUDE_COLLECTION_IDS = ["local-install", "uncategorized"]

type SavedSettings = { auto_launch: boolean | null; last_pick: string | null }

// Where versions up to 1.2.2 kept these in browser storage
const LEGACY_KEYS: [keyof SavedSettings, string][] = [
	["auto_launch", "deck-roulette-auto-launch"],
	["last_pick", "deck-roulette-last-pick"],
]

export type LocalCollection = { id: string; name: string; apps: number[] }

export type GameSource = { key: string; name: string; appIds: number[] }

export const saveSetting = async (
	serverApi: ServerAPI,
	key: keyof SavedSettings,
	value: boolean | string
): Promise<boolean> => {
	const res = await serverApi.callPluginMethod<
		{ key: string; value: boolean | string },
		null
	>("save_setting", { key, value })
	if (!res.success) console.error("DeckRoulette: could not save", key)
	return res.success
}

export const loadSettings = async (
	serverApi: ServerAPI
): Promise<SavedSettings> => {
	const res = await serverApi.callPluginMethod<{}, SavedSettings>(
		"get_settings",
		{}
	)
	if (!res.success) throw new Error(String(res.result))
	const settings = res.result

	// Move old values across once; keep them if the save fails
	for (const [key, legacyKey] of LEGACY_KEYS) {
		const old = window.localStorage.getItem(legacyKey)
		if (old === null) continue
		if (settings[key] === null) {
			const value = key === "auto_launch" ? old === "true" : old
			if (!(await saveSetting(serverApi, key, value))) continue
			Object.assign(settings, { [key]: value })
		}
		window.localStorage.removeItem(legacyKey)
	}
	return settings
}

// TabMaster keys its data by the 32-bit Steam account ID
export const currentUserId = (): string => {
	const { App } = window as any
	return BigInt.asUintN(32, BigInt(App.m_CurrentUser.strSteamID)).toString()
}

// Drops games that no longer exist (e.g. removed non-Steam shortcuts)
export const existingApps = (appIds: number[]): number[] => {
	const { appStore }: { appStore?: AppStore } = window as any
	if (!appStore) return appIds
	return appIds.filter((id) => !!appStore.GetAppOverviewByAppID(id))
}

// True when the panel was removed because the menu closed, not because you left the plugin
let keepPlace = false;

/** Puts the panel at the top when it's opened from the plugin list, and holds it
 *	there while it settles. Reopening the menu, or `skip`, leaves it alone. */
export function holdPanelAtTop(from: Element | null, skip = false): () => void {
	const parents: HTMLElement[] = [];
	for (let el = from?.parentElement; el; el = el.parentElement) parents.push(el);
	// Decky's wrapper around a plugin's panel: it stays when only the menu closes
	const wrapper = parents.find((el) => el.style.paddingTop === "16px");
	const remember = () => {
		setTimeout(() => (keepPlace = !!wrapper?.isConnected));
	};
	if (skip || keepPlace) return remember;
	const toTop = () => parents.forEach((el) => { if (el.scrollTop > 0) el.scrollTop = 0; });
	const stop = () => parents.forEach((el) => el.removeEventListener("scroll", toTop));
	toTop();
	parents.forEach((el) => el.addEventListener("scroll", toTop));
	const timers = [50, 150, 350].map((ms) => setTimeout(toTop, ms));
	timers.push(setTimeout(stop, 400));
	return () => {
		timers.forEach(clearTimeout);
		stop();
		remember();
	};
}

// Held in memory from plugin start, so the panel's first frame is already complete
export const cache = {
	autoLaunch: false,
	lastPick: null as string | null,
	localCollections: [] as LocalCollection[],
}

const report = (e: unknown) => console.error("DeckRoulette:", e)

let settingsRequest: Promise<void> | null = null

// Reads settings.json once (retrying next time if it fails); the cache leads after that
export const ensureSettings = (serverApi: ServerAPI): Promise<void> => {
	if (!settingsRequest) {
		settingsRequest = loadSettings(serverApi)
			.then((saved) => {
				cache.autoLaunch = saved.auto_launch === true
				cache.lastPick = saved.last_pick
			})
			.catch((e) => {
				settingsRequest = null
				report(e)
			})
	}
	return settingsRequest
}

// Comes back empty when TabMaster isn't installed
export const refreshLocalCollections = async (serverApi: ServerAPI) => {
	try {
		const res = await serverApi.callPluginMethod<
			{ user_id: string },
			LocalCollection[]
		>("get_local_collections", { user_id: currentUserId() })
		if (res.success) cache.localCollections = res.result
	} catch (e) {
		report(e)
	}
}

export const randomIndex = (max: number) => Math.floor(Math.random() * max)

const launchGame = (appId: number) => {
	try {
		const { appStore }: { appStore?: AppStore } = window as any
		const overview = appStore?.GetAppOverviewByAppID(appId)
		// m_gameid also covers non-Steam shortcuts; plain appid is the fallback
		const gameId = overview?.m_gameid ? String(overview.m_gameid) : String(appId)
		SteamClient.Apps.RunGame(gameId, "", -1, 100)
	} catch (e) {
		console.error("DeckRoulette: failed to launch game", e)
	}
}

export const navigateToRandomGame = (
	appIds: number[],
	autoLaunch: boolean = false,
	installedIds: Set<number> = new Set()
) => {
	if (!appIds.length) return
	const randomAppId = appIds[randomIndex(appIds.length)]
	Router.Navigate(`/library/app/${randomAppId}`)
	Router.CloseSideMenus()
	// Only auto-launch installed games; uninstalled ones just open their page
	if (autoLaunch && installedIds.has(randomAppId)) {
		launchGame(randomAppId)
	}
}

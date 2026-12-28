import {
	ButtonItem,
	definePlugin,
	PanelSection,
	PanelSectionRow,
	ServerAPI,
	staticClasses,
	ToggleField,
} from "decky-frontend-lib"
import { useEffect, useRef, useState } from "react"
import { GiPerspectiveDiceSixFacesRandom } from "react-icons/gi"

import {
	currentUserId,
	existingApps,
	EXCLUDE_COLLECTION_IDS,
	GameSource,
	loadAutoLaunch,
	loadLastPick,
	LocalCollection,
	navigateToRandomGame,
	saveAutoLaunch,
	saveLastPick,
} from "./utils"

const DeckRoulette = ({ serverApi }: { serverApi: ServerAPI }) => {
	const { collectionStore }: { collectionStore: CollectionStore } =
		window as any

	const collections = collectionStore.userCollections

	const localGames: SteamCollection = collectionStore.localGamesCollection

	const allInstalled = [
		...localGames.visibleApps,
		...collectionStore.deckDesktopApps.visibleApps,
	]

	const myGamesCollection = collectionStore.myGamesCollection

	const installedIds = new Set(allInstalled.map((app) => app.appid))

	const [autoLaunch, setAutoLaunch] = useState<boolean>(loadAutoLaunch())

	const [lastPick, setLastPick] = useState(loadLastPick())
	const [localCollections, setLocalCollections] = useState<
		LocalCollection[]
	>([])

	const topRef = useRef<HTMLDivElement>(null)
	const [loaded, setLoaded] = useState(false)

	// Comes back empty when TabMaster isn't installed
	useEffect(() => {
		const load = async () => {
			const res = await serverApi.callPluginMethod<
				{ user_id: string },
				LocalCollection[]
			>("get_local_collections", { user_id: currentUserId() })
			if (res.success) setLocalCollections(res.result)
		}
		load()
			.catch((e) =>
				console.error(
					"DeckRoulette: could not load local collections",
					e
				)
			)
			.finally(() => setLoaded(true))
	}, [])

	// Waits for local collections, since they can add a button at the top
	useEffect(() => {
		if (!loaded) return undefined
		const scrollToTop = () => {
			let el = topRef.current?.parentElement
			while (el) {
				if (el.scrollTop > 0) el.scrollTop = 0
				el = el.parentElement
			}
		}
		// Select the first item too, or Steam scrolls back to the old selection
		const focusFirst = () => {
			topRef.current
				?.querySelector<HTMLElement>('button, [tabindex="0"]')
				?.focus()
			scrollToTop()
		}
		// Repeated because Steam can restore the scroll position late
		const timers = [
			setTimeout(focusFirst, 50),
			setTimeout(scrollToTop, 150),
			setTimeout(scrollToTop, 350),
		]
		return () => timers.forEach(clearTimeout)
	}, [loaded])

	const installedSource: GameSource | null = localGames
		? {
				key: "installed",
				name: localGames.displayName,
				appIds: allInstalled.map((app) => app.appid),
		  }
		: null

	const allSource: GameSource = {
		key: "all",
		name: myGamesCollection.displayName,
		appIds: myGamesCollection.visibleApps.map((app) => app.appid),
	}

	const steamSources: GameSource[] = collections
		.filter((c) => !EXCLUDE_COLLECTION_IDS.includes(c.id))
		.map((c) => ({
			key: `steam:${c.id}`,
			name: c.displayName,
			appIds: c.visibleApps.map((app) => app.appid),
		}))

	const localSources: GameSource[] = localCollections
		.map((c) => ({
			key: `local:${c.id}`,
			name: c.name,
			appIds: existingApps(c.apps),
		}))
		.filter((c) => c.appIds.length > 0)

	// Undefined if the saved collection has since been deleted
	const lastSource = [
		installedSource,
		allSource,
		...steamSources,
		...localSources,
	].find((source) => source?.key === lastPick)

	const sourceButton = (source: GameSource, label?: string) => (
		<PanelSectionRow key={source.key}>
			<ButtonItem
				layout="below"
				label={label}
				onClick={() => {
					if (source.appIds.length) {
						saveLastPick(source.key)
						setLastPick(source.key)
					}
					navigateToRandomGame(source.appIds, autoLaunch, installedIds)
				}}
			>
				{source.name} ({source.appIds.length})
			</ButtonItem>
		</PanelSectionRow>
	)

	/* Uncomment to enable in-plugin custom lists
	const [customLists, setCustomLists] = useState<{
		[key: string]: number[]
	}>()
	const [editingList, setEditingList] = useState<{
		listName?: string
		appIds: number[]
	}>()

	useEffect(() => {
		serverApi
			.callPluginMethod<{}, { [key: string]: number[] }>(
				"get_game_lists",
				{}
			)
			.then((res) => {
				console.log(res)
				if (!res.success) return
				setCustomLists(res.result)
			})
	}, [])

	if (editingList)
		return (
			<ListEditor
				currentName={editingList.listName}
				currentList={editingList.appIds}
				setEditingList={setEditingList}
				serverApi={serverApi}
				setCustomLists={setCustomLists}
			/>
		)
  */

	return (
		<div ref={topRef}>
			<PanelSection title="Random Game">
				{lastSource ? sourceButton(lastSource, "Last picked") : null}
				<PanelSectionRow>
					<ToggleField
						label="Auto-launch game"
						description="Launch the random game right away (installed games only)"
						checked={autoLaunch}
						onChange={(value) => {
							setAutoLaunch(value)
							saveAutoLaunch(value)
						}}
					/>
				</PanelSectionRow>
				{installedSource ? sourceButton(installedSource) : null}
				{sourceButton(allSource)}
			</PanelSection>
			{/* <PanelSection title="Custom Game Lists">
				{customLists
					? Object.entries(customLists).map(([listName, appIds]) => (
							<PanelSectionRow key={listName}>
								<CustomListItem
									onSelect={() =>
										navigateToRandomGame(appIds)
									}
									onEdit={() =>
										setEditingList({ listName, appIds })
									}
									onDelete={() =>
										serverApi
											.callPluginMethod(
												"delete_game_list",
												{ name: listName }
											)
											.then((res) => {
												if (res.success)
													setCustomLists(res.result)
											})
									}
								>
									<span>
										{listName} ({appIds.length})
									</span>
								</CustomListItem>
							</PanelSectionRow>
					  ))
					: null}
				<PanelSectionRow>
					<ButtonItem
						layout="below"
						onClick={() => {
							showModal(
								<ListNameModal
									initialText=""
									onOK={(listName) =>
										setEditingList({ listName, appIds: [] })
									}
								/>
							)
						}}
					>
						Add New List
					</ButtonItem>
				</PanelSectionRow>
			</PanelSection> */}
			<PanelSection title="Steam Collections">
				{steamSources.map((source) => sourceButton(source))}
			</PanelSection>
			{localSources.length > 0 ? (
				<PanelSection title="Local Collections">
					{localSources.map((source) => sourceButton(source))}
				</PanelSection>
			) : null}
		</div>
	)
}

export default definePlugin((serverApi: ServerAPI) => {
	return {
		title: <div className={staticClasses.Title}>DeckRoulette</div>,
		content: <DeckRoulette serverApi={serverApi} />,
		icon: <GiPerspectiveDiceSixFacesRandom />,
		alwaysRender: false,
		onDismount() {},
	}
})

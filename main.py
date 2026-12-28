import json
import os
from settings import SettingsManager

# The decky plugin module is located at decky-loader/plugin
# For easy intellisense checkout the decky-loader code one directory up
# or add the `decky-loader/plugin` path to `python.analysis.extraPaths` in `.vscode/settings.json`
import decky_plugin

# DeckRoulette's own settings: settings.json in the plugin's settings folder
store = SettingsManager(name="settings", settings_directory=decky_plugin.DECKY_PLUGIN_SETTINGS_DIR)


class Plugin:
    game_lists = SettingsManager("deck-roulette", os.path.join(decky_plugin.DECKY_PLUGIN_SETTINGS_DIR, "gameLists.json"))

    # A normal method. It can be called from JavaScript using call_plugin_function("method_1", argument1, argument2)
    async def add(self, left, right):
        return left + right

    # Asyncio-compatible long-running code, executed in a task when the plugin is loaded
    async def _main(self):
        decky_plugin.logger.info("Hello World!")

    # Function called first during the unload process, utilize this to handle your plugin being removed
    async def _unload(self):
        decky_plugin.logger.info("Goodbye World!")
        pass

    # Read-only: returns TabMaster's Local Collections for this user, or [] if
    # TabMaster isn't installed or has none
    async def get_local_collections(self, user_id):
        plugins_dir = os.path.dirname(decky_plugin.DECKY_PLUGIN_DIR)
        settings_root = os.path.dirname(decky_plugin.DECKY_PLUGIN_SETTINGS_DIR)
        try:
            for folder in os.listdir(plugins_dir):
                try:
                    with open(os.path.join(plugins_dir, folder, "plugin.json"), encoding="utf-8") as f:
                        if json.load(f).get("name") != "TabMaster":
                            continue
                except (OSError, ValueError):
                    continue
                with open(os.path.join(settings_root, folder, "settings.json"), encoding="utf-8") as f:
                    user = json.load(f).get("usersDict", {}).get(user_id, {})
                return [
                    {"id": key, "name": value["name"], "apps": value["apps"]}
                    for key, value in user.get("local_collections", {}).items()
                ]
        except Exception as e:
            decky_plugin.logger.error(f"Could not read TabMaster local collections: {e}")
        return []

    async def get_settings(self):
        store.read()
        return {key: store.getSetting(key, None) for key in ("auto_launch", "last_pick")}

    async def save_setting(self, key, value):
        store.setSetting(key, value)

    # # Get Game Lists
    # async def get_game_lists(self):
    #     self.game_lists.read()
    #     self.game_lists
    #     return self.game_lists.getSetting("gameLists", {})
    
    # # Update Game List
    # async def update_game_list(self, name, new_list, new_name=None):
    #     self.game_lists.read()
    #     game_lists = self.game_lists.getSetting("gameLists", {})
    #     if new_name is not None:
    #         game_lists[new_name] = new_list
    #         del game_lists[name]
    #     else:
    #         game_lists[name] = new_list
    #     self.game_lists.setSetting("gameLists", game_lists)
    #     self.game_lists.commit()
    #     decky_plugin.logger.info(game_lists)
    #     return game_lists
    
    # # Delete Game List
    # async def delete_game_list(self, name):
    #     self.game_lists.read()
    #     game_lists = self.game_lists.getSetting("gameLists", {})
    #     del game_lists[name]
    #     self.game_lists.setSetting("gameLists", game_lists)
    #     self.game_lists.commit()
    #     decky_plugin.logger.info(game_lists)
    #     return game_lists

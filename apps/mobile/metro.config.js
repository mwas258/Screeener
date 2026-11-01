const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// The app imports shared calculation code from ../../packages/shared by relative path: let Metro read that folder.
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, "../../packages/shared")];

module.exports = withNativeWind(config, { input: "./global.css" });

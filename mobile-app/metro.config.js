const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../shared")];
if (!config.resolver.assetExts.includes("db")) config.resolver.assetExts.push("db");

module.exports = config;

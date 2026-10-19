/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Standard-range 4:2:0. JPEG frames otherwise come out as full-range yuvj420p,
// which some phones and players refuse to open.
Config.setPixelFormat("yuv420p");

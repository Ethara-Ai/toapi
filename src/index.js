/**
 * Port of `toapi/__init__.py`.
 *
 * The selectors live in `toapi/htmlparsing` exactly as they live in the
 * `htmlparsing` package on PyPI, so the import in user code stays a separate
 * one rather than being folded in here.
 */

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export const __version__ = require("../package.json").version;

export { Api, SystemExit } from "./api.js";
export { Item } from "./item.js";

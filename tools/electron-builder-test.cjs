/* The installer legs' build: electron-builder.js under the test identity of tools/test-identity.cjs, with the test door's mark
 * (tools/test-door.cjs) since the legs drive the installed copy.
 *   electron-builder --win --config tools/electron-builder-test.cjs      (from the tree's root) */
"use strict";
const path = require("node:path");
module.exports = require("./test-door.cjs").doorConfig(
  require("./test-identity.cjs").testConfig(require("../electron-builder.js"), "desk", path.join(__dirname, "..")));

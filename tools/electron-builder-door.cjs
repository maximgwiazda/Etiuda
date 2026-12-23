/* A build made to be driven by the harness: electron-builder.js with the test door's mark (tools/test-door.cjs).
 *   electron-builder --win --dir --config tools/electron-builder-door.cjs      (from the tree's root) */
"use strict";
module.exports = require("./test-door.cjs").doorConfig(require("../electron-builder.js"));

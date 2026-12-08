const path = require("path")
const { execSync } = require("child_process")

module.exports = function() {
    // Compile test controllers so the runtime ControllerLoader can find them.
    execSync("npx tsc -p ./tests --outDir tests/js", { stdio: "inherit", cwd: path.resolve(__dirname, "..") })
}

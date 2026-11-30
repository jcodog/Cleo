import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const config = require("../package.json")
const expectedVersions = {
  react: config.dependencies.react,
  "react-dom": config.dependencies["react-dom"],
  typescript: config.devDependencies.typescript,
}

if (expectedVersions.react !== expectedVersions["react-dom"])
  throw new Error("Mobile React and React DOM must use the same version.")

// Expo validates SDK and native package compatibility. Check the explicitly
// selected React pair and compiler against the versions in this workspace.
for (const [name, expected] of Object.entries(expectedVersions)) {
  const { version } = require(`${name}/package.json`)
  if (version !== expected)
    throw new Error(`Mobile ${name} must be ${expected}; found ${version}.`)
}

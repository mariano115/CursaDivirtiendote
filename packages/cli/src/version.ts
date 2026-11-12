/**
 * Version of the CLI, written into every receipt (`cliVersion`). Kept in sync with package.json
 * by a test, so the CLI never has to read files at run time to know it.
 */
export const CLI_VERSION = '0.1.0';

/** Oldest Node major the CLI supports (`engines.node` in package.json). */
export const MIN_NODE_MAJOR = 22;

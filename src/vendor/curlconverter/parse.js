import { CCError, clip } from "./utils.js";
import parser from "./shell/Parser.js";
import { Word } from "./shell/Word.js";
import { tokenize } from "./shell/tokenizer.js";
import { parseArgs, curlLongOpts, curlLongOptsShortened, curlShortOpts } from "./curl/opts.js";
import { buildRequests } from "./Request.js";
export { COMMON_SUPPORTED_ARGS } from "./curl/opts.js";
function tokenizeArgv(curlCommand) {
    if (curlCommand.length === 0) {
        throw new CCError("no arguments provided");
    }
    if (curlCommand[0].trim() !== "curl") {
        throw new CCError('command should begin with "curl" but instead begins with ' +
            JSON.stringify(clip(curlCommand[0])));
    }
    return [[curlCommand.map((arg) => new Word(arg)), undefined, undefined]];
}
/**
 * Accepts a string of Bash code or a tokenized argv array.
 * Returns an array of parsed curl objects.
 * @param command a string of Bash code containing at least one curl command or an
 * array of shell argument tokens (meant for passing process.argv).
 */
export function parse(command, supportedArgs, warnings = []) {
    const tree = typeof command === "string" ? parser.parse(command) : null;
    try {
        const commands = tree ? tokenize(tree, command, warnings) : tokenizeArgv(command);
        const requests = [];
        for (const [argv, stdin, stdinFile] of commands) {
            const [globalConfig] = parseArgs(argv, curlLongOpts, curlLongOptsShortened, curlShortOpts, supportedArgs, warnings);
            requests.push(...buildRequests(globalConfig, stdin, stdinFile));
        }
        return requests;
    } finally {
        // Option diagnostics can still reference syntax nodes after tokenization.
        tree?.delete();
    }
}

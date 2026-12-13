export function warnf(global_, warning) {
    global_.warnings.push(warning);
}
function underline(node, startIndex, endIndex, curlCommand) {
    if (startIndex === endIndex) {
        endIndex++;
    }
    // TODO: \r ?
    let lineStart = startIndex;
    if (startIndex > 0) {
        // If it's -1 we're on the first line
        lineStart = curlCommand.lastIndexOf("\n", startIndex - 1) + 1;
    }
    let underlineLength = endIndex - startIndex;
    let lineEnd = curlCommand.indexOf("\n", startIndex);
    if (lineEnd === -1) {
        lineEnd = curlCommand.length;
    }
    else if (lineEnd < endIndex) {
        // Add extra "^" past the end of a line to signal that the node continues
        underlineLength = lineEnd - startIndex + 1;
    }
    const line = curlCommand.slice(lineStart, lineEnd);
    const underline = " ".repeat(startIndex - lineStart) + "^".repeat(underlineLength);
    return line + "\n" + underline;
}
export function underlineCursor(node, curlCommand) {
    return underline(node, node.startIndex, node.endIndex, curlCommand);
}
export function underlineNode(node, curlCommand) {
    // doesn't include leading whitespace
    const command = node.tree.rootNode;
    let startIndex = node.startIndex;
    let endIndex = node.endIndex;
    if (!curlCommand) {
        curlCommand = command.text;
        startIndex -= command.startIndex;
        endIndex -= command.startIndex;
    }
    return underline(node, startIndex, endIndex, curlCommand);
}

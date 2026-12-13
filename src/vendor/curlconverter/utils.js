export class CCError extends Error {
}
export function clip(s, maxLength = 30) {
    if (s.length > maxLength) {
        return s.slice(0, maxLength - 3) + "...";
    }
    return s;
}
export const UTF8encoder = new TextEncoder();
// Note: !has() will lead to type errors
// TODO: replace with Object.hasOwn() once Node 16 is EOL'd on 2023-09-11
export function has(obj, prop) {
    return Object.prototype.hasOwnProperty.call(obj, prop);
}
export function isInt(s) {
    return /^\s*[+-]?\d+$/.test(s);
}

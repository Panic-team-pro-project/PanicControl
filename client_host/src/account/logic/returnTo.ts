// eslint-disable-next-line no-control-regex
const unsafeChars = /[\\\u0000-\u001f\u007f]/;

export function safeReturnTo(value: string | null): string | null {
    if (value === null || !/^\/(?![/\\])/.test(value) || unsafeChars.test(value)) {
        return null;
    }

    return value;
}

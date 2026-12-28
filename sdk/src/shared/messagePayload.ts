/** Payload of an action or a message: `data` is left out when the caller gave none. */
export function messagePayload(type: string, data: unknown[]): { type: string; data?: unknown } {
    return data[0] === undefined ? { type } : { type, data: data[0] };
}

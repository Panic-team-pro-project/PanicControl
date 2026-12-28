import type { AccountErrorCode } from '../account.types';

export class AccountApiError extends Error {
    readonly status: number;
    readonly code: AccountErrorCode;

    constructor(status: number, code: AccountErrorCode, message: string) {
        super(message);
        this.name = 'AccountApiError';
        this.status = status;
        this.code = code;
    }
}

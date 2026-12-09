import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSdkLogger } from '../../src/shared/sdkLogger.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('createSdkLogger', () => {
    it('logs with the PanicControl prefix when debug is on', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const logger = createSdkLogger(true);
        logger.log('hello');
        logger.warn('careful');

        expect(log).toHaveBeenCalledWith('[PanicControl] hello');
        expect(warn).toHaveBeenCalledWith('[PanicControl] careful');
    });

    it('stays silent when debug is off', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const logger = createSdkLogger(false);
        logger.log('hello');
        logger.warn('careful');

        expect(log).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    });
});

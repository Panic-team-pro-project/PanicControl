import { GameSettings } from './GameSettings.js';

export default class SettingsManager {
    static settings = new GameSettings();

    static get(key) {
        return this.settings[key];
    }

    static set(key, value) {
        if (!(key in this.settings)) return;

        this.settings[key] = value;
    }

    static toggle(key) {
        if (typeof this.settings[key] !== 'boolean') return;

        this.settings[key] = !this.settings[key];
    }

    static getAll() {
        return this.settings;
    }
}

/* global Phaser */

import SettingsManager from './SettingsManager.js';

export default class AudioManager {
    static currentBGM = null;

    static playSFX(scene, key) {
        if (!scene || !scene.sound) return;

        const volume = Phaser.Math.Clamp(SettingsManager.get('sfxVolume'), 0, 1);

        if (volume <= 0 || !scene.cache.audio.exists(key)) return;

        scene.sound.play(key, { volume });
    }

    static playBGM(scene, key) {
        if (!scene || !scene.sound) return null;
        if (!scene.cache.audio.exists(key)) return null;

        this.stopBGM();

        const volume = Phaser.Math.Clamp(SettingsManager.get('bgmVolume'), 0, 1);

        if (volume <= 0) return null;

        this.currentBGM = scene.sound.add(key, {
            volume,
            loop: true,
        });

        this.currentBGM.play();

        return this.currentBGM;
    }

    static stopBGM() {
        if (!this.currentBGM) return;

        this.currentBGM.stop();
        this.currentBGM.destroy();
        this.currentBGM = null;
    }

    static updateBGMVolume() {
        if (!this.currentBGM) return;

        this.currentBGM.setVolume(Phaser.Math.Clamp(SettingsManager.get('bgmVolume'), 0, 1));
    }
}

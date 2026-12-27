/* global Phaser */
import AudioManager from '../systems/AudioManager.js';

export default class CountdownScene extends Phaser.Scene {
    constructor() {
        super('CountdownScene');
        this.countdownText = null;
        this.settings = null;
    }

    preload() {
        this.load.audio('countdown-beep', 'src/assets/snd_countdown.wav');
        this.load.audio('countdown-go', 'src/assets/snd_clash_start.wav');
    }

    create() {
        const { width, height } = this.scale;

        this.settings = this.registry.get('gameSettings');

        this.add.rectangle(width / 2, height / 2, width, height, 0x171727);

        this.add.circle(width * 0.15, height * 0.4, 100, 0x29294a, 0.35);
        this.add.circle(width * 0.85, height * 0.4, 120, 0x29294a, 0.35);

        this.add
            .text(width / 2, 45, 'REAL TIME FIGHTER', {
                fontSize: '36px',
                color: '#ffffff',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.countdownText = this.add
            .text(width / 2, height / 2, '', {
                fontSize: '120px',
                color: '#ffffff',
                fontStyle: 'bold',
                stroke: '#000000',
                strokeThickness: 10,
            })
            .setOrigin(0.5)
            .setDepth(200);

        this.startCountdown();

        this.events.once('shutdown', this.cleanup, this);
    }

    startCountdown() {
        let count = 3;

        const showNumber = () => {
            if (count > 0) {
                this.countdownText.setText(String(count));
                this.countdownText.setColor('#ffffff');
                this.countdownText.setScale(0.5);
                this.countdownText.setAlpha(1);

                AudioManager.playSFX(this, 'countdown-beep');

                this.tweens.add({
                    targets: this.countdownText,
                    scale: 1.3,
                    duration: 300,
                    ease: 'Back.easeOut',
                });

                count--;

                this.time.delayedCall(1000, showNumber);
            } else {
                this.showGo();
            }
        };

        showNumber();
    }

    showGo() {
        this.countdownText.setText('GO!');
        this.countdownText.setColor('#55ff88');
        this.countdownText.setScale(0.5);
        this.countdownText.setAlpha(1);

        AudioManager.playSFX(this, 'countdown-go');

        if (!this.settings || this.settings.flashing) {
            this.cameras.main.flash(200, 255, 255, 255);
        }

        this.tweens.add({
            targets: this.countdownText,
            scale: 1.5,
            alpha: 0,
            duration: 700,
            ease: 'Back.easeOut',
        });

        this.time.delayedCall(300, () => {
            this.scene.start('ArenaScene', { settings: this.settings });
        });
    }

    cleanup() {
        this.time.removeAllEvents();
        this.tweens.killAll();
    }
}

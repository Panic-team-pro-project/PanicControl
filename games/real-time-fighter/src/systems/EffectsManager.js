/* global Phaser */

export default class EffectsManager {
    constructor(scene) {
        this.scene = scene;
    }

    explosion(x, y, color) {
        const center = this.scene.add.circle(x, y, 15, color);

        this.scene.tweens.add({
            targets: center,
            scale: 5,
            alpha: 0,
            duration: 450,
            ease: 'Cubic.easeOut',
            onComplete: () => center.destroy(),
        });

        // Explosion particles
        for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 * i) / 12;

            const distance = Phaser.Math.Between(50, 100);

            const particle = this.scene.add.circle(x, y, Phaser.Math.Between(4, 8), color);

            this.scene.tweens.add({
                targets: particle,
                x: x + Math.cos(angle) * distance,
                y: y + Math.sin(angle) * distance,
                alpha: 0,
                scale: 0.2,
                duration: Phaser.Math.Between(300, 500),
                ease: 'Cubic.easeOut',
                onComplete: () => particle.destroy(),
            });
        }

        const flash = this.scene.add.circle(x, y, 25, 0xffffff, 0.8);

        this.scene.tweens.add({
            targets: flash,
            scale: 3,
            alpha: 0,
            duration: 180,
            onComplete: () => flash.destroy(),
        });
    }

    hit(x, y, color) {
        const impact = this.scene.add.circle(x, y, 18, color);

        this.scene.tweens.add({
            targets: impact,
            scale: 2.5,
            alpha: 0,
            duration: 180,
            ease: 'Quad.easeOut',
            onComplete: () => impact.destroy(),
        });
    }
}

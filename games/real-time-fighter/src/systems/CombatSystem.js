/* global Phaser */

export default class CombatSystem {
    constructor(scene, playerManager) {
        this.scene = scene;
        this.playerManager = playerManager;
    }

    update() {
        const players = this.playerManager.getAll();

        for (const attacker of players) {
            if (!attacker.isDashing || attacker.isDead) {
                continue;
            }

            for (const target of players) {
                if (attacker === target || target.isDead || attacker.dashHits.has(target.id)) {
                    continue;
                }

                const attackerBounds = attacker.sprite.getBounds();
                const targetBounds = target.sprite.getBounds();

                const colliding = Phaser.Geom.Intersects.RectangleToRectangle(
                    attackerBounds,
                    targetBounds,
                );

                if (!colliding) continue;

                this.hitPlayer(attacker, target);
            }
        }
    }

    hitPlayer(attacker, target) {
        // Only one hit per target per dash
        attacker.dashHits.add(target.id);

        const direction = attacker.dashDirection;

        target.knockback(direction, attacker.id);

        this.scene.effects.hit(target.sprite.x, target.sprite.y, target.color);
        this.scene.cameras.main.shake(100, 0.006);
    }
}

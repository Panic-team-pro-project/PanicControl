/* global Phaser */
import Player from '../objects/Player.js';

export default class PlayerManager {
    constructor(scene) {
        this.scene = scene;

        this.players = new Map();

        this.colors = [
            0x38bdf8, 0xf472b6, 0xa3e635, 0xfacc15, 0xa78bfa, 0xfb923c, 0x2dd4bf, 0xf87171,
        ];
    }

    updatePlayers(list) {
        const connected = list.filter((player) => player.isConnected);

        const activeIds = new Set(connected.map((player) => player.playerId));

        // Remove disconnected players
        for (const [id, player] of this.players) {
            if (!activeIds.has(id)) {
                player.destroy();
                this.players.delete(id);
            }
        }

        // Add new players
        connected.forEach((data, index) => {
            if (this.players.has(data.playerId)) {
                return;
            }

            const spawn = this.getSpawn(index);

            const color = this.colors[index % this.colors.length];

            const player = new Player(this.scene, data, spawn.x, spawn.y, color);

            this.players.set(data.playerId, player);

            this.scene.physics.add.collider(player.sprite, this.scene.platform);
        });
    }

    getSpawn(index) {
        const { width } = this.scene.scale;

        const spacing = 100;

        const totalWidth = Math.min((this.players.size + 1) * spacing, width - 150);

        const startX = (width - totalWidth) / 2;

        return {
            x: startX + index * spacing,
            y: 450,
        };
    }

    getPlayer(playerId) {
        return this.players.get(playerId);
    }

    getAll() {
        return Array.from(this.players.values());
    }

    update(time, delta) {
        for (const player of this.players.values()) {
            player.update(time, delta);
        }
    }

    checkDeaths() {
        const { width, height } = this.scene.scale;

        for (const player of this.players.values()) {
            if (player.isDead) {
                if (this.scene.time.now >= player.respawnAt) {
                    const spawn = this.getRespawnPosition(player);

                    player.respawn(spawn.x, spawn.y);
                }

                continue;
            }

            const outside =
                player.sprite.y > height + 80 ||
                player.sprite.x < -100 ||
                player.sprite.x > width + 100;

            if (outside) {
                player.die();
            }
        }
    }

    getRespawnPosition(player) {
        const { width } = this.scene.scale;

        return {
            x: Phaser.Math.Clamp(player.sprite.x, 150, width / 2),
            y: 430,
        };
    }

    awardHit(playerId) {
        const player = this.players.get(playerId);
        if (!player) return;

        player.score += 1;
    }

    awardElimination(playerId) {
        const player = this.players.get(playerId);
        if (!player) return;

        player.score += 20;
    }
}

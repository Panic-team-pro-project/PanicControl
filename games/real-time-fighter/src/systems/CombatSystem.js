/* global Phaser */
import AudioManager from '../systems/AudioManager.js';

export default class CombatSystem {
    constructor(scene, playerManager) {
        this.scene = scene;
        this.playerManager = playerManager;

        // Clash configuration
        this.activeClash = null;
        this.clashDuration = 3000;

        // Clash visuals
        this.clashText = null;
        this.clashVisual = null;

        this.clashVisualKey = 'clash-bg';

        // Player visual effects
        this.playerVisuals = new Map();
    }

    // UPDATE
    update() {
        const players = this.playerManager.getAll();

        if (this.activeClash) {
            this.updateClash();
        }

        // Exclude only the players currently clashing
        const clashPlayers = this.activeClash
            ? new Set([this.activeClash.player1.id, this.activeClash.player2.id])
            : new Set();

        for (const attacker of players) {
            if (
                !attacker.isDashing ||
                attacker.isDead ||
                attacker.isClashing ||
                clashPlayers.has(attacker.id)
            ) {
                continue;
            }

            for (const target of players) {
                if (
                    attacker === target ||
                    target.isDead ||
                    target.isClashing ||
                    clashPlayers.has(target.id) ||
                    attacker.dashHits.has(target.id)
                ) {
                    continue;
                }

                const attackerBounds = attacker.sprite.getBounds();
                const targetBounds = target.sprite.getBounds();

                const colliding = Phaser.Geom.Intersects.RectangleToRectangle(
                    attackerBounds,
                    targetBounds,
                );

                if (!colliding) continue;

                if (target.isDashing && attacker.dashDirection === -target.dashDirection) {
                    this.startClash(attacker, target);
                } else {
                    this.hitPlayer(attacker, target);
                }

                break;
            }
        }
    }

    // START CLASH
    startClash(player1, player2) {
        if (this.activeClash) return;
        AudioManager.playSFX(this.scene, 'clash-start');

        player1.dashHits.add(player2.id);
        player2.dashHits.add(player1.id);

        // Freeze both players using their existing physics bodies
        player1.isClashing = true;
        player2.isClashing = true;

        player1.isDashing = false;
        player2.isDashing = false;

        player1.moveDirection = 0;
        player2.moveDirection = 0;

        player1.body.setVelocity(0, 0);
        player2.body.setVelocity(0, 0);

        player1.body.setAllowGravity(false);
        player2.body.setAllowGravity(false);

        player1.body.setImmovable(true);
        player2.body.setImmovable(true);

        this.activeClash = {
            player1,
            player2,

            score1: 0,
            score2: 0,

            startTime: this.scene.time.now,
            endTime: this.scene.time.now + this.clashDuration,

            flashUntil: 0,
        };

        // Create player visual effects
        this.setupPlayerVisual(player1);
        this.setupPlayerVisual(player2);

        // Create background visual
        const centerX = (player1.sprite.x + player2.sprite.x) / 2;

        const centerY = (player1.sprite.y + player2.sprite.y) / 2;

        if (this.scene.textures.exists(this.clashVisualKey)) {
            this.clashVisual = this.scene.add
                .image(centerX, centerY, this.clashVisualKey)
                .setDisplaySize(240, 150)
                .setAlpha(0.9);
        } else {
            this.clashVisual = this.scene.add
                .rectangle(centerX, centerY, 240, 150, 0x514b85, 0.9)
                .setStrokeStyle(4, 0xffffff, 0.8);
        }

        this.clashVisual.setDepth(1);

        // Put players above background
        player1.sprite.setDepth(2);
        player2.sprite.setDepth(2);

        // DASH text
        this.clashText = this.scene.add
            .text(centerX, centerY - 115, 'DASH!', {
                fontSize: '64px',
                color: '#ffffff',
                fontStyle: 'bold',
                stroke: '#171727',
                strokeThickness: 9,
            })
            .setOrigin(0.5)
            .setDepth(10);

        // Continuous text animation
        this.scene.tweens.add({
            targets: this.clashText,
            angle: {
                from: -3,
                to: 3,
            },
            scale: {
                from: 1,
                to: 1.08,
            },
            duration: 65,
            yoyo: true,
            repeat: -1,
        });

        this.scene.cameras.main.shake(150, 0.008);

        this.updateClashVisuals();
    }

    // SETUP PLAYER VISUAL
    setupPlayerVisual(player) {
        this.playerVisuals.set(player.id, {
            originalColor: player.color,
            originalRotation: player.sprite.rotation,

            pressUntil: 0,
            flashUntil: 0,

            baseX: player.sprite.x,
            baseY: player.sprite.y,
        });
    }

    // REGISTER PHONE BUTTON PRESS
    registerMash(playerId) {
        if (!this.activeClash) return;

        const clash = this.activeClash;

        let player = null;

        if (playerId === clash.player1.id) {
            clash.score1++;
            player = clash.player1;
        } else if (playerId === clash.player2.id) {
            clash.score2++;
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            player = clash.player2;
        } else {
            return;
        }

        const visual = this.playerVisuals.get(playerId);

        if (visual) {
            visual.pressUntil = this.scene.time.now + 180;
            visual.flashUntil = this.scene.time.now + 100;
        }

        // Flash and shake background
        clash.flashUntil = this.scene.time.now + 100;

        if (this.clashVisual) {
            this.scene.tweens.add({
                targets: this.clashVisual,
                angle: {
                    from: -2,
                    to: 2,
                },
                duration: 45,
                yoyo: true,
            });
        }

        this.updateClashVisuals();
        AudioManager.playSFX(this.scene, 'swing');
        AudioManager.playSFX(this.scene, 'punch');
    }

    // UPDATE CLASH
    updateClash() {
        const clash = this.activeClash;

        if (!clash) return;

        if (this.scene.time.now >= clash.endTime) {
            this.resolveClash();
            return;
        }

        this.updateClashVisuals();
    }

    // UPDATE ALL CLASH VISUALS
    updateClashVisuals() {
        const clash = this.activeClash;

        if (!clash) return;

        const p1 = clash.player1;
        const p2 = clash.player2;

        const now = this.scene.time.now;

        const centerX = (p1.sprite.x + p2.sprite.x) / 2;

        const centerY = (p1.sprite.y + p2.sprite.y) / 2;

        // Background positioning and flash
        if (this.clashVisual) {
            this.clashVisual.setPosition(centerX, centerY);

            const flashing = now < clash.flashUntil;

            if (this.clashVisual.type === 'Image') {
                if (flashing) {
                    this.clashVisual.setTint(0xffffff);
                } else {
                    this.clashVisual.clearTint();
                }
            } else {
                this.clashVisual.setFillStyle(flashing ? 0xffffff : 0x514b85, 0.9);
            }
        }

        // DASH text positioning
        if (this.clashText) {
            this.clashText.setPosition(centerX, centerY - 115);
        }

        // Player animations
        for (const player of [p1, p2]) {
            const visual = this.playerVisuals.get(player.id);

            if (!visual) continue;

            const pressing = now < visual.pressUntil;

            const intensity = pressing ? 0.14 : 0.035;

            // Subtle continuous shake, stronger when pressing
            player.sprite.setRotation(Math.sin(now * 0.045 + String(player.id).length) * intensity);

            // White flash on press
            if (now < visual.flashUntil) {
                player.sprite.setTint(0xffffff);
            } else {
                player.sprite.setTint(visual.originalColor);
            }
        }
    }

    // RESOLVE CLASH
    resolveClash() {
        const clash = this.activeClash;

        if (!clash) return;

        const p1 = clash.player1;
        const p2 = clash.player2;

        const score1 = clash.score1;
        const score2 = clash.score2;

        AudioManager.playSFX(this.scene, 'clash-end');
        this.destroyClashVisuals();

        this.activeClash = null;

        if (score1 > score2) {
            this.clashWinner(p1, p2);
        } else if (score2 > score1) {
            this.clashWinner(p2, p1);
        } else {
            this.clashDraw(p1, p2);
        }
    }

    // DESTROY VISUALS
    destroyClashVisuals() {
        if (this.clashText) {
            this.scene.tweens.killTweensOf(this.clashText);
            this.clashText.destroy();
            this.clashText = null;
        }

        if (this.clashVisual) {
            this.scene.tweens.killTweensOf(this.clashVisual);
            this.clashVisual.destroy();
            this.clashVisual = null;
        }

        // Restore player visuals
        for (const [id, visual] of this.playerVisuals) {
            const player = this.playerManager.getPlayer(id);

            if (!player) continue;

            player.sprite.setRotation(0);
            player.sprite.setTint(visual.originalColor);
            player.sprite.setDepth(0);
        }

        this.playerVisuals.clear();
    }

    // END PLAYER CLASH
    endPlayerClash(player) {
        player.isClashing = false;

        player.body.setAllowGravity(true);
        player.body.setImmovable(false);

        player.sprite.setRotation(0);
        player.sprite.setTint(player.color);
        player.sprite.setDepth(0);
    }

    // WINNER EJECTS LOSER
    clashWinner(winner, loser) {
        this.endPlayerClash(winner);
        this.endPlayerClash(loser);

        const direction = Math.sign(loser.sprite.x - winner.sprite.x) || winner.dashDirection;

        loser.knockback(direction, winner.id);

        loser.body.setVelocity(direction * 1100, -750);

        this.scene.effects.hit(loser.sprite.x, loser.sprite.y, loser.color);

        this.scene.cameras.main.shake(250, 0.015);
    }

    // DRAW
    clashDraw(p1, p2) {
        this.endPlayerClash(p1);
        this.endPlayerClash(p2);

        p1.body.setVelocity(-p1.dashDirection * 400, -300);

        p2.body.setVelocity(-p2.dashDirection * 400, -300);
    }

    // NORMAL DASH HIT
    hitPlayer(attacker, target) {
        attacker.dashHits.add(target.id);

        const direction = attacker.dashDirection;

        target.knockback(direction, attacker.id);

        this.scene.effects.hit(target.sprite.x, target.sprite.y, target.color);

        this.scene.cameras.main.shake(100, 0.006);
    }
}

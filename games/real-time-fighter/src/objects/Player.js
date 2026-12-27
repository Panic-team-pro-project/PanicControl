import AudioManager from '../systems/AudioManager.js';

export default class Player {
    constructor(scene, playerData, x, y, color) {
        this.scene = scene;

        this.id = playerData.playerId;
        this.name = playerData.name;

        this.color = color;

        // Movement configuration
        this.moveSpeed = 300;
        this.jumpForce = 550;
        this.maxJumps = 2;

        // Dash configuration
        this.dashSpeed = 850;
        this.dashDuration = 180;
        this.dashCooldown = 1000;

        // Combat configuration
        this.knockbackX = 700;
        this.knockbackY = 550;
        this.stunDuration = 500;

        // Player state
        this.facing = 1;
        this.moveDirection = 0;
        this.jumpCount = 0;

        this.isDashing = false;
        this.isClashing = false;

        this.dashDirection = 1;
        this.dashReadyAt = 0;
        this.dashUntil = 0;
        this.dashHits = new Set();

        this.isStunned = false;
        this.isDead = false;

        this.respawnAt = 0;

        this.score = 0;
        this.lastAttackerId = null;

        // Visual state
        this.currentAnimation = null;
        this.hurtUntil = 0;

        // Sprite
        this.sprite = scene.add.sprite(x, y, 'player-idle');

        this.sprite.setDisplaySize(128, 128);
        this.sprite.setTint(color);
        this.sprite.setOrigin(0.5, 0.5);

        // Physics
        scene.physics.add.existing(this.sprite);

        this.body = this.sprite.body;

        this.body.setSize(70, 128);
        this.body.setOffset((128 - 70) / 2, 0);

        this.body.setCollideWorldBounds(false);
        this.body.setMaxVelocity(1000, 1200);

        // Player name
        this.nameText = scene.add
            .text(x, y - 78, this.name, {
                fontSize: '18px',
                color: '#ffffff',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        // Dash indicator
        this.dashText = scene.add
            .text(x, y + 78, '', {
                fontSize: '13px',
                color: '#aaaaaa',
            })
            .setOrigin(0.5);

        // Cooldown indicator
        this.cooldownBar = scene.add.rectangle(x, y + 95, 42, 5, 0x22dd88);
    }

    // VISUALS

    playAnimation(key) {
        if (this.currentAnimation === key) {
            return;
        }

        this.currentAnimation = key;

        if (key === 'player-idle') {
            this.sprite.stop();
            this.sprite.setTexture('player-idle');
        } else if (key === 'player-jump') {
            this.sprite.stop();
            this.sprite.setTexture('player-jump');
        } else if (key === 'player-hurt') {
            this.sprite.stop();
            this.sprite.setTexture('player-hurt');
        } else if (key === 'player-dash') {
            this.sprite.stop();
            this.sprite.setTexture('player-attack-1');
        } else {
            this.sprite.play(key);
        }

        // Always preserve the player's tint
        this.sprite.setTint(this.color);
    }

    updateAnimation(time) {
        if (this.isDead) return;

        // Clash and dash animations
        if (this.isClashing) {
            this.playAnimation('player-attack');
            return;
        }
        if (this.isDashing) {
            this.playAnimation('player-dash');
            return;
        }

        // Hurt animation
        if (this.isStunned && time < this.hurtUntil) {
            this.playAnimation('player-hurt');
            return;
        }

        // Jump animation
        const grounded = this.body.blocked.down || this.body.touching.down;

        if (!grounded) {
            this.playAnimation('player-jump');
            return;
        }

        // Walking animation
        if (this.moveDirection !== 0 && !this.isStunned) {
            this.playAnimation('player-walk');
            return;
        }

        // Idle animation
        this.playAnimation('player-idle');
    }

    // MOVEMENT

    setDirection(direction) {
        if (this.isDead || this.isStunned || this.isClashing) return;

        this.moveDirection = direction;

        if (direction !== 0) {
            this.facing = Math.sign(direction);
        }
    }

    stopDirection(direction) {
        if (this.moveDirection === direction) {
            this.moveDirection = 0;
        }
    }

    // JUMP

    jump() {
        if (this.isDead || this.isStunned || this.isDashing || this.isClashing) {
            return;
        }

        const grounded = this.body.blocked.down || this.body.touching.down;

        if (grounded) {
            this.jumpCount = 0;
        }

        if (this.jumpCount >= this.maxJumps) {
            return;
        }

        this.jumpCount++;

        this.body.setVelocityY(-this.jumpForce);

        this.scene.tweens.add({
            targets: this.sprite,
            scaleX: 1.15,
            scaleY: 0.85,
            duration: 80,
            yoyo: true,
        });

        AudioManager.playSFX(this.scene, 'jump');
    }

    // DASH

    dash() {
        if (this.isDead || this.isStunned || this.isDashing || this.isClashing) {
            return;
        }

        const now = this.scene.time.now;

        if (now < this.dashReadyAt) {
            return;
        }

        this.dashDirection = this.moveDirection !== 0 ? this.moveDirection : this.facing;

        this.facing = this.dashDirection;

        this.isDashing = true;

        this.dashUntil = now + this.dashDuration;
        this.dashReadyAt = now + this.dashCooldown;

        this.dashHits.clear();

        this.body.setAllowGravity(false);

        this.body.setVelocity(this.dashDirection * this.dashSpeed, 0);

        this.scene.time.delayedCall(this.dashDuration, () => {
            if (this.isDead) return;

            this.endDash();
        });
    }

    endDash() {
        if (!this.isDashing) return;

        this.isDashing = false;

        this.body.setAllowGravity(true);

        this.currentAnimation = null;
    }

    // CLASH

    beginClash() {
        this.isClashing = true;

        this.isDashing = false;
        this.moveDirection = 0;

        this.body.setVelocity(0, 0);
        this.body.setAllowGravity(false);
        this.body.setImmovable(true);

        this.currentAnimation = null;
    }

    endClash() {
        if (!this.isClashing) return;

        this.isClashing = false;

        this.body.setAllowGravity(true);
        this.body.setImmovable(false);

        this.currentAnimation = null;
    }

    // KNOCKBACK

    knockback(direction, attackerId = null) {
        if (this.isDead) return;

        this.endDash();
        this.endClash();

        this.isStunned = true;
        this.moveDirection = 0;

        AudioManager.playSFX(this.scene, 'punch');

        this.body.setAllowGravity(true);
        this.body.setImmovable(false);

        // Play hurt animation
        this.hurtUntil = this.scene.time.now + this.stunDuration;

        this.currentAnimation = null;

        if (attackerId && attackerId !== this.id) {
            this.lastAttackerId = attackerId;
            this.scene.playerManager.awardHit(attackerId);
        }

        this.body.setVelocity(direction * this.knockbackX, -this.knockbackY);

        this.scene.time.delayedCall(this.stunDuration, () => {
            if (!this.isDead) {
                this.isStunned = false;
                this.currentAnimation = null;
            }
        });
    }

    // UPDATE

    update(time) {
        if (this.isDead) return;

        if (this.isDashing && time >= this.dashUntil) {
            this.endDash();
        }

        // Normal horizontal movement
        if (!this.isDashing && !this.isStunned && !this.isClashing) {
            this.body.setVelocityX(this.moveDirection * this.moveSpeed);
        }

        // Reset double jump when grounded
        if (this.body.blocked.down || this.body.touching.down) {
            this.jumpCount = 0;
        }

        // Update animation
        this.updateAnimation(time);

        // Keep sprite facing direction
        this.sprite.setFlipX(this.facing < 0);

        // Keep UI attached to player
        this.nameText.setPosition(this.sprite.x, this.sprite.y - 78);

        this.dashText.setPosition(this.sprite.x, this.sprite.y + 78);

        this.cooldownBar.setPosition(this.sprite.x, this.sprite.y + 95);

        // Dash cooldown indicator
        const remaining = Math.max(0, this.dashReadyAt - time);

        const progress = 1 - remaining / this.dashCooldown;

        this.cooldownBar.width = 42 * progress;

        this.cooldownBar.setFillStyle(remaining === 0 ? 0x22dd88 : 0xffaa33);

        this.dashText.setText(remaining === 0 ? 'DASH READY' : 'COOLDOWN');
    }

    // DEATH

    die() {
        if (this.isDead) return;

        this.isDead = true;

        this.endDash();
        this.endClash();

        this.body.setVelocity(0, 0);
        this.body.setEnable(false);

        this.sprite.setVisible(false);
        this.nameText.setVisible(false);
        this.dashText.setVisible(false);
        this.cooldownBar.setVisible(false);

        this.scene.effects.explosion(this.sprite.x, this.sprite.y, this.color);

        this.scene.cameras.main.shake(250, 0.012);

        this.respawnAt = this.scene.time.now + 2000;
        if (this.lastAttackerId != null) {
            this.scene.playerManager.awardElimination(this.lastAttackerId);
        }
        AudioManager.playSFX(this.scene, 'ko');
    }

    // RESPAWN

    respawn(x, y) {
        this.isDead = false;

        this.sprite.setPosition(x, y);

        this.body.reset(x, y);

        this.body.setEnable(true);
        this.body.setAllowGravity(true);
        this.body.setImmovable(false);

        this.body.setVelocity(0, 0);

        this.moveDirection = 0;
        this.jumpCount = 0;

        this.isStunned = false;
        this.isDashing = false;
        this.isClashing = false;

        this.dashReadyAt = 0;
        this.dashHits.clear();

        this.hurtUntil = 0;
        this.currentAnimation = null;

        this.sprite.setTint(this.color);
        this.sprite.setFlipX(false);
        this.sprite.setVisible(true);

        this.nameText.setVisible(true);
        this.dashText.setVisible(true);
        this.cooldownBar.setVisible(true);

        this.lastAttackerId = null;

        this.scene.tweens.add({
            targets: this.sprite,
            alpha: 0.3,
            duration: 100,
            yoyo: true,
            repeat: 3,
        });
    }

    // DESTROY

    destroy() {
        this.sprite.destroy();
        this.nameText.destroy();
        this.dashText.destroy();
        this.cooldownBar.destroy();
    }
}

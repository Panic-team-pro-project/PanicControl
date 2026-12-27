/* global Phaser */
import PlayerManager from '../systems/PlayerManager.js';
import CombatSystem from '../systems/CombatSystem.js';
import EffectsManager from '../systems/EffectsManager.js';
import AudioManager from '../systems/AudioManager.js';
import SettingsManager from '../systems/SettingsManager.js';
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

export default class ArenaScene extends Phaser.Scene {
    constructor() {
        super('ArenaScene');
        this.multiplayer = null;
        this.playerManager = null;
        this.combat = null;
        this.effects = null;
        this.matchDuration = 180;
        this.remainingTime = 180;
        this.matchEnding = false;
        this.timerText = null;
        this.playerHUD = new Map();
        this.lastJoystick = new Map();
        this.hudAccumulator = 0;
        this.hudInterval = 150;
        this.lastDisplayedSecond = -1;
        this.settings = null;

        this.matchStarted = false;
    }

    init() {
        this.multiplayer = null;
        this.playerManager = null;
        this.combat = null;
        this.effects = null;
        this.remainingTime = this.matchDuration;
        this.matchEnding = false;
        this.timerText = null;
        this.playerHUD = new Map();
        this.lastJoystick = new Map();
        this.hudAccumulator = 0;
        this.lastDisplayedSecond = -1;

        this.matchStarted = false;
    }

    preload() {
        this.load.image('clash-bg', 'src/assets/spr_clash_bg.png');
        this.load.image('player-idle', 'src/assets/s_player_one_idle.png');
        this.load.image('player-jump', 'src/assets/s_player_one_jump.png');
        this.load.image('player-hurt', 'src/assets/s_player_one_hurt.png');

        this.load.image('player-attack-1', 'src/assets/s_player_one_attack.png');
        this.load.image('player-attack-2', 'src/assets/s_player_one_attack_2.png');
        this.load.image('player-attack-3', 'src/assets/s_player_one_attack_3.png');

        // Two-frame spritesheet
        this.load.spritesheet('player-walk', 'src/assets/s_player_one_walk.png', {
            frameWidth: 128,
            frameHeight: 128,
        });

        // Countdown and match sounds
        this.load.audio('arena-music', 'src/assets/mus_battle.mp3');
        this.load.audio('jump', 'src/assets/snd_jump.wav');
        this.load.audio('clash-start', 'src/assets/snd_clash_start.wav');
        this.load.audio('clash-end', 'src/assets/snd_clashend.wav');
        this.load.audio('punch', 'src/assets/snd_punch.wav');
        this.load.audio('swing', 'src/assets/snd_swing.wav');
        this.load.audio('stop', 'src/assets/snd_countdown.wav');
        this.load.audio('ko', 'src/assets/snd_ko.wav');
    }

    createPlayerAnimations() {
        // Walking animation
        this.anims.create({
            key: 'player-walk',
            frames: this.anims.generateFrameNumbers('player-walk', {
                start: 0,
                end: 1,
            }),
            frameRate: 8,
            repeat: -1,
        });

        // Attack animation (used for dashing and clashing)
        this.anims.create({
            key: 'player-attack',
            frames: [
                { key: 'player-attack-1' },
                { key: 'player-attack-2' },
                { key: 'player-attack-3' },
            ],
            frameRate: 12,
            repeat: -1,
        });
    }

    create() {
        this.createPlayerAnimations();
        this.physics.world.resume();
        this.settings = this.registry.get('gameSettings');

        const { width, height } = this.scale;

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

        this.timerText = this.add
            .text(width / 2, 100, '03:00', {
                fontSize: '36px',
                color: '#ffffff',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.platform = this.add.rectangle(width / 2, height - 190, 750, 30, 0x555577);

        this.physics.add.existing(this.platform, true);

        this.add.rectangle(width / 2, height - 172, 750, 5, 0x9999cc);

        this.effects = new EffectsManager(this);
        this.playerManager = new PlayerManager(this);
        this.combat = new CombatSystem(this, this.playerManager);

        this.multiplayer = new ConsoleSDK();
        this.setupSDK();

        this.events.on('update', this.updateGame, this);

        this.events.once('shutdown', this.cleanup, this);

        AudioManager.playBGM(this, 'arena-music');
    }

    setupSDK() {
        this.multiplayer.onConnect(() => {
            this.multiplayer
                .setControllerLayout({
                    components: [
                        { type: 'joystick', id: 'move', label: 'MOVE' },
                        { type: 'button', id: 'jump', label: 'JUMP' },
                        { type: 'button', id: 'dash', label: 'DASH' },
                    ],
                })
                .catch((error) => {
                    ConsoleSDK.error('Controller setup failed:', error);
                });
        });

        this.multiplayer.onUpdatePlayers((players) => {
            if (this.matchEnding || !this.playerManager) return;

            this.playerManager.updatePlayers(players);
            this.syncPlayerHUD();

            const connectedIds = new Set(
                players.filter((player) => player.isConnected).map((player) => player.playerId),
            );

            for (const id of this.lastJoystick.keys()) {
                if (!connectedIds.has(id)) {
                    this.lastJoystick.delete(id);
                }
            }
        });

        this.multiplayer.onAction('button', (playerId, data) => {
            if (this.matchEnding) return;
            this.handleButtonAction(playerId, data);
        });

        this.multiplayer.onAction('joystick', (playerId, data) => {
            if (this.matchEnding) return;
            this.handleJoystickAction(playerId, data);
        });
    }

    handleButtonAction(playerId, data) {
        if (!data || !this.playerManager || this.matchEnding) return;

        const player = this.playerManager.getPlayer(playerId);

        if (!player || player.isDead) return;

        // During a clash, DASH becomes the MASH button
        if (player.isClashing) {
            if (data.id === 'dash') {
                this.combat.registerMash(playerId);
            }

            return;
        }

        switch (data.id) {
            case 'jump':
                player.jump();
                break;

            case 'dash':
                player.dash();
                break;
        }
    }

    handleJoystickAction(playerId, data) {
        if (!data || !this.playerManager || typeof data.x !== 'number') return;

        const player = this.playerManager.getPlayer(playerId);
        if (!player || player.isDead || this.matchEnding) return;

        const x = Phaser.Math.Clamp(Math.abs(data.x) < 0.3 ? 0 : data.x, -1, 1);

        const previous = this.lastJoystick.get(playerId);

        if (previous !== undefined && Math.abs(x - previous) < 0.05) {
            return;
        }

        this.lastJoystick.set(playerId, x);
        player.setDirection(x);
    }

    createPlayerHUD(player, index, total) {
        const { width, height } = this.scale;
        const gap = 6;
        const panelWidth = Math.min(190, (width - 30 - (total - 1) * gap) / Math.max(total, 1));
        const panelHeight = 85;
        const totalWidth = total * panelWidth + (total - 1) * gap;
        const startX = (width - totalWidth) / 2;
        const x = startX + index * (panelWidth + gap) + panelWidth / 2;
        const y = height - panelHeight / 2 - 12;

        const container = this.add.container(x, y).setDepth(50);

        const color = player.color;
        const colorHex = `#${color.toString(16).padStart(6, '0')}`;

        const background = this.add.rectangle(0, 0, panelWidth, panelHeight, 0x171727, 0.95);
        background.setStrokeStyle(3, color);

        const accent = this.add.rectangle(0, -panelHeight / 2 + 5, panelWidth - 6, 8, color);

        const name = this.add.text(-panelWidth / 2 + 10, -19, player.name, {
            fontSize: '15px',
            color: colorHex,
            fontStyle: 'bold',
            fixedWidth: panelWidth - 20,
        });

        const score = this.add
            .text(0, 16, `${player.score || 0} PTS`, {
                fontSize: '30px',
                color: '#ffffff',
                fontStyle: 'bold',
                stroke: colorHex,
                strokeThickness: 2,
            })
            .setOrigin(0.5);

        container.add([background, accent, name, score]);

        this.playerHUD.set(player.id, {
            container,
            name,
            score,
            lastScore: player.score || 0,
            lastName: player.name,
        });
    }

    syncPlayerHUD() {
        if (!this.playerManager) return;

        const players = this.playerManager.getAll();
        const activeIds = new Set(players.map((player) => player.id));

        let changed = false;

        for (const [id, hud] of this.playerHUD) {
            if (!activeIds.has(id)) {
                hud.container.destroy();
                this.playerHUD.delete(id);
                changed = true;
            }
        }

        players.forEach((player, index) => {
            if (!this.playerHUD.has(player.id)) {
                this.createPlayerHUD(player, index, players.length);
                changed = true;
            }
        });

        if (!changed) return;

        const { width, height } = this.scale;
        const total = players.length;
        const gap = 6;
        const panelWidth = Math.min(190, (width - 30 - (total - 1) * gap) / Math.max(total, 1));
        const totalWidth = total * panelWidth + (total - 1) * gap;
        const startX = (width - totalWidth) / 2;

        players.forEach((player, index) => {
            const hud = this.playerHUD.get(player.id);
            if (!hud) return;

            hud.container.setPosition(
                startX + index * (panelWidth + gap) + panelWidth / 2,
                height - 54,
            );
        });
    }

    refreshPlayerHUD() {
        if (!this.playerManager) return;

        for (const player of this.playerManager.getAll()) {
            const hud = this.playerHUD.get(player.id);
            if (!hud) continue;

            const score = player.score || 0;

            if (hud.lastScore !== score) {
                hud.score.setText(`${score} PTS`);
                hud.lastScore = score;
            }

            if (hud.lastName !== player.name) {
                hud.name.setText(player.name);
                hud.lastName = player.name;
            }
        }
    }

    updateGame(time, delta) {
        if (!this.playerManager || this.matchEnding) return;

        this.remainingTime = Math.max(0, this.remainingTime - delta / 1000);

        const displayedTime = Math.ceil(this.remainingTime);

        if (displayedTime !== this.lastDisplayedSecond) {
            this.lastDisplayedSecond = displayedTime;

            const minutes = Math.floor(displayedTime / 60);
            const seconds = displayedTime % 60;

            this.timerText.setText(
                `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
            );

            this.timerText.setColor(displayedTime <= 10 ? '#ff5555' : '#ffffff');
        }

        if (this.remainingTime <= 0) {
            this.endMatch();
            return;
        }

        this.playerManager.update(time, delta);
        this.combat.update();
        this.playerManager.checkDeaths();

        this.hudAccumulator += delta;

        if (this.hudAccumulator >= this.hudInterval) {
            this.hudAccumulator %= this.hudInterval;
            this.refreshPlayerHUD();
        }
    }

    endMatch() {
        if (this.matchEnding) return;

        this.matchEnding = true;
        this.physics.world.pause();

        AudioManager.playSFX(this, 'stop');
        AudioManager.stopBGM();

        this.playerManager.getAll().forEach((player) => {
            player.moveDirection = 0;
            player.body.setVelocity(0, 0);
            player.endDash();
            player.isStunned = false;
        });

        const { width, height } = this.scale;

        const timeUp = this.add
            .text(width / 2, height / 2, "TIME'S UP", {
                fontSize: '76px',
                color: '#ff5555',
                fontStyle: 'bold',
                stroke: '#000000',
                strokeThickness: 8,
            })
            .setOrigin(0.5)
            .setDepth(100);

        if (!this.settings || SettingsManager.get('screenShake')) {
            this.cameras.main.shake(250, 0.004);
        }

        this.tweens.add({
            targets: timeUp,
            scale: 1.12,
            duration: 250,
            yoyo: true,
            repeat: 2,
            ease: 'Sine.easeInOut',
        });

        this.time.delayedCall(3000, () => {
            const results = this.playerManager.getAll().map((player) => ({
                id: player.id,
                name: player.name,
                score: player.score || 0,
                color: player.color,
            }));

            this.scene.start('VictoryScene', { results });
        });
    }

    cleanup() {
        this.events.off('update', this.updateGame, this);
        this.time.removeAllEvents();
        this.tweens.killAll();

        for (const hud of this.playerHUD.values()) {
            hud.container.destroy();
        }

        this.playerHUD.clear();
        this.lastJoystick.clear();

        if (this.playerManager) {
            this.playerManager.getAll().forEach((player) => player.destroy());
            this.playerManager.players.clear();
        }

        this.playerManager = null;
        this.combat = null;
        this.effects = null;
        this.multiplayer = null;
    }
}

/* global Phaser */
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';
import SettingsManager from '../systems/SettingsManager.js';

export default class MainMenuScene extends Phaser.Scene {
    constructor() {
        super('MainMenuScene');
        this.multiplayer = null;
        this.currentScreen = 'main';
        this.selectedIndex = 0;
        this.mainOptions = ['PLAY', 'SETTINGS', 'QUIT'];
        this.settingsOptions = [
            'SCREEN SHAKE',
            'FLASHING EFFECTS',
            'BACKGROUND MUSIC',
            'SOUND EFFECTS',
            'BACK',
        ];
        this.menuItems = [];
        this.menuContainer = null;
        this.lastDpadInput = 0;
        this.inputCooldown = 180;
    }

    create() {
        const { width, height } = this.scale;

        this.add.rectangle(width / 2, height / 2, width, height, 0x171727);
        this.add.circle(width * 0.15, height * 0.25, 100, 0x29294a, 0.5);
        this.add.circle(width * 0.85, height * 0.75, 150, 0x29294a, 0.4);

        this.title = this.add
            .text(width / 2, 85, 'REAL TIME FIGHTER', {
                fontSize: '42px',
                color: '#ffffff',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.menuContainer = this.add.container(width / 2, height / 2);

        this.instructions = this.add
            .text(width / 2, height - 45, 'D-PAD: NAVIGATE     CONFIRM: SELECT', {
                fontSize: '16px',
                color: '#aaaacc',
            })
            .setOrigin(0.5);

        this.showMainMenu();

        this.multiplayer = new ConsoleSDK();
        this.setupSDK();

        this.events.once('shutdown', this.cleanup, this);
    }

    setupSDK() {
        this.multiplayer.onConnect(() => {
            this.multiplayer
                .setControllerLayout({
                    components: [
                        { type: 'dpad', id: 'move', label: 'NAVIGATE' },
                        { type: 'button', id: 'confirm', label: 'CONFIRM' },
                    ],
                })
                .catch((error) => {
                    ConsoleSDK.error('Controller setup failed:', error);
                });
        });

        this.multiplayer.onAction('dpad', (playerId, data) => {
            this.handleDPadAction(playerId, data);
        });

        this.multiplayer.onAction('button', (playerId, data) => {
            this.handleButtonAction(playerId, data);
        });
    }

    handleDPadAction(playerId, data) {
        if (!data) return;

        let direction = null;

        if (typeof data.direction === 'string') {
            direction = data.direction.toLowerCase();
        } else if (typeof data.value === 'string') {
            direction = data.value.toLowerCase();
        } else if (typeof data.x === 'number' && typeof data.y === 'number') {
            if (Math.abs(data.y) > Math.abs(data.x)) {
                direction = data.y < 0 ? 'up' : 'down';
            } else {
                direction = data.x < 0 ? 'left' : 'right';
            }
        }

        if (!direction || ['center', 'none', 'neutral'].includes(direction)) return;

        const now = this.time.now;

        if (now - this.lastDpadInput < this.inputCooldown) return;

        this.lastDpadInput = now;

        switch (direction) {
            case 'up':
                this.navigate(-1);
                break;

            case 'down':
                this.navigate(1);
                break;

            case 'left':
                this.adjustSetting(-1);
                break;

            case 'right':
                this.adjustSetting(1);
                break;
        }
    }

    handleButtonAction(playerId, data) {
        if (data?.id === 'confirm') {
            this.confirmSelection();
        }
    }

    navigate(direction) {
        const options = this.currentScreen === 'main' ? this.mainOptions : this.settingsOptions;

        this.selectedIndex = (this.selectedIndex + direction + options.length) % options.length;

        this.refreshMenu();
    }

    confirmSelection() {
        if (this.currentScreen === 'main') {
            switch (this.selectedIndex) {
                case 0:
                    this.startGame();
                    break;

                case 1:
                    this.showSettings();
                    break;

                case 2:
                    this.quitGame();
                    break;
            }

            return;
        }

        switch (this.selectedIndex) {
            case 0:
                SettingsManager.toggle('screenShake');
                break;

            case 1:
                SettingsManager.toggle('flashing');
                break;

            case 2:
                SettingsManager.set('bgmVolume', SettingsManager.get('bgmVolume') >= 1 ? 0 : 1);
                break;

            case 3:
                SettingsManager.set('sfxVolume', SettingsManager.get('sfxVolume') >= 1 ? 0 : 1);
                break;

            case 4:
                this.showMainMenu();
                return;
        }

        this.refreshMenu();
    }

    adjustSetting(direction) {
        if (this.currentScreen !== 'settings') return;

        switch (this.selectedIndex) {
            case 2:
                SettingsManager.set(
                    'bgmVolume',
                    Phaser.Math.Clamp(SettingsManager.get('bgmVolume') + direction * 0.1, 0, 1),
                );
                break;

            case 3:
                SettingsManager.set(
                    'sfxVolume',
                    Phaser.Math.Clamp(SettingsManager.get('sfxVolume') + direction * 0.1, 0, 1),
                );
                break;

            default:
                return;
        }

        this.refreshMenu();
    }

    showMainMenu() {
        this.currentScreen = 'main';
        this.selectedIndex = 0;
        this.title.setText('REAL TIME FIGHTER');
        this.refreshMenu();
    }

    showSettings() {
        this.currentScreen = 'settings';
        this.selectedIndex = 0;
        this.title.setText('ACCESSIBILITY & SETTINGS');
        this.refreshMenu();
    }

    refreshMenu() {
        this.menuContainer.removeAll(true);
        this.menuItems = [];

        const options = this.currentScreen === 'main' ? this.mainOptions : this.settingsOptions;

        const spacing = this.currentScreen === 'main' ? 75 : 65;
        const startY = -((options.length - 1) * spacing) / 2;

        options.forEach((option, index) => {
            let label = option;

            if (this.currentScreen === 'settings') {
                switch (index) {
                    case 0:
                        label = `SCREEN SHAKE: ${SettingsManager.get('screenShake') ? 'ON' : 'OFF'}`;
                        break;

                    case 1:
                        label = `FLASHING EFFECTS: ${SettingsManager.get('flashing') ? 'ON' : 'OFF'}`;
                        break;

                    case 2: {
                        const volume = Phaser.Math.Clamp(
                            SettingsManager.get('bgmVolume') || 0,
                            0,
                            1,
                        );
                        label = `BACKGROUND MUSIC: ${Math.round(volume * 100)}%`;
                        break;
                    }

                    case 3: {
                        const volume = Phaser.Math.Clamp(
                            SettingsManager.get('sfxVolume') || 0,
                            0,
                            1,
                        );
                        label = `SOUND EFFECTS: ${Math.round(volume * 100)}%`;
                        break;
                    }
                }
            }

            const selected = index === this.selectedIndex;
            const y = startY + index * spacing;

            const background = this.add.rectangle(0, y, 430, 50, selected ? 0x7777cc : 0x303047);

            background.setStrokeStyle(selected ? 3 : 1, selected ? 0xffffff : 0x555577);

            const text = this.add
                .text(0, y, selected ? `> ${label} <` : label, {
                    fontSize: '23px',
                    color: selected ? '#ffff66' : '#ffffff',
                    fontStyle: selected ? 'bold' : 'normal',
                })
                .setOrigin(0.5);

            this.menuContainer.add([background, text]);
            this.menuItems.push({ background, text });
        });
    }

    startGame() {
        this.multiplayer
            .setControllerLayout({
                components: [],
            })
            .catch((error) => {
                ConsoleSDK.error('Controller setup failed:', error);
            });
        this.scene.start('CountdownScene');
    }

    quitGame() {
        this.multiplayer.stopGame();
    }

    cleanup() {
        this.multiplayer = null;
    }
}

/* global Phaser */
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

export default class VictoryScene extends Phaser.Scene {
    constructor() {
        super('VictoryScene');
        this.multiplayer = null;
        this.results = [];
    }

    init(data) {
        this.results = data.results || [];
    }

    create() {
        const { width, height } = this.scale;

        this.add.rectangle(width / 2, height / 2, width, height, 0x171727);
        this.add.circle(width * 0.15, height * 0.2, 100, 0x29294a, 0.5);
        this.add.circle(width * 0.85, height * 0.8, 120, 0x29294a, 0.5);

        this.results.sort((a, b) => b.score - a.score);

        const highestScore = this.results.length ? this.results[0].score : null;
        const winners =
            highestScore === null
                ? []
                : this.results.filter((player) => player.score === highestScore);
        const isDraw = winners.length > 1;

        const title = winners.length === 0 ? 'NO WINNER' : isDraw ? "IT'S A DRAW!" : 'VICTORY!';

        this.add
            .text(width / 2, 55, title, {
                fontSize: '56px',
                color: isDraw ? '#facc15' : '#22dd88',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        if (winners.length > 0) {
            const winnerName = isDraw
                ? winners.map((player) => player.name).join(' & ')
                : winners[0].name;

            this.add
                .text(width / 2, 125, winnerName, {
                    fontSize: '28px',
                    color: '#ffffff',
                    fontStyle: 'bold',
                    align: 'center',
                    wordWrap: { width: width - 80 },
                })
                .setOrigin(0.5);
        }

        this.add
            .text(width / 2, 195, 'FINAL SCORES', {
                fontSize: '24px',
                color: '#aaaacc',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.results.forEach((player, index) => {
            const y = 250 + index * 48;
            const isWinner = player.score === highestScore;

            this.add
                .rectangle(width / 2 - 190, y, 390, 40, isWinner ? 0x315c48 : 0x303047)
                .setStrokeStyle(1, isWinner ? 0x22dd88 : 0x555577);

            this.add.rectangle(width / 2 - 355, y, 22, 22, player.color);

            this.add
                .text(width / 2 - 335, y, player.name, {
                    fontSize: '20px',
                    color: isWinner ? '#22dd88' : '#ffffff',
                    fontStyle: isWinner ? 'bold' : 'normal',
                })
                .setOrigin(0, 0.5);

            this.add
                .text(width / 2 + 5, y, `${player.score} PTS`, {
                    fontSize: '20px',
                    color: isWinner ? '#22dd88' : '#ffffff',
                    fontStyle: 'bold',
                })
                .setOrigin(0.5);
        });

        this.add
            .text(width / 2, height - 105, 'WAITING FOR HOST TO RESTART', {
                fontSize: '19px',
                color: '#aaaacc',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.add
            .text(width / 2, height - 70, 'USE YOUR PHONE CONTROLLER', {
                fontSize: '14px',
                color: '#777799',
            })
            .setOrigin(0.5);

        this.cameras.main.fadeIn(500, 0, 0, 0);

        this.multiplayer = new ConsoleSDK();
        this.setupSDK();
    }

    setupSDK() {
        this.multiplayer.onConnect(() => {
            this.multiplayer
                .setControllerLayout({
                    components: [
                        { type: 'button', id: 'restart', label: 'RESTART ARENA' },
                        { type: 'button', id: 'quit', label: 'QUIT GAME' },
                    ],
                })
                .catch((error) => {
                    ConsoleSDK.error('Controller setup failed:', error);
                });
        });

        this.multiplayer.onAction('button', (playerId, data) => {
            this.handleButtonAction(playerId, data);
        });
    }

    handleButtonAction(playerId, data) {
        if (!data) return;

        switch (data.id) {
            case 'restart':
                this.restartArena();
                break;
            case 'quit':
                this.quitGame();
                break;
        }
    }

    restartArena() {
        this.scene.stop('VictoryScene');
        this.scene.start('CountdownScene');
    }

    quitGame() {
        this.multiplayer.stopGame();
    }
}

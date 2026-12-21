/* global Phaser */
export default class GameScene extends Phaser.Scene {
    constructor(multiplayer) {
        super('GameScene');

        this.multiplayer = multiplayer;
        this.characters = new Map();
        this.scores = new Map();
    }

    init() {
        const { width, height } = this.scale;

        // Background
        this.add.rectangle(width / 2, height / 2, width, height, 0x171717);

        this.add
            .text(width / 2, 55, 'REAL TIME ARENA', {
                fontSize: '48px',
                color: '#ffffff',
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        this.add
            .text(width / 2, 105, 'PRESS JUMP ON YOUR PHONE!', {
                fontSize: '20px',
                color: '#aaaaaa',
            })
            .setOrigin(0.5);

        // Ground
        this.add.rectangle(width / 2, height - 60, width, 20, 0x444444);

        // Multiplayer events
        this.multiplayer.subscribe((event) => {
            if (event.type === 'playersUpdated') {
                this.updatePlayers(event.players);
            }

            if (event.type === 'jump') {
                this.playerJump(event.playerId);
            }
            if (event.type === 'move-left') {
                this.playerMove(event.playerId, 'left');
            }
            if (event.type === 'move-right') {
                this.playerMove(event.playerId, 'right');
            }
        });

        this.updatePlayers(this.multiplayer.getPlayers());
    }

    updatePlayers(players) {
        const activeIds = new Set(
            players.filter((player) => player.isConnected).map((player) => player.playerId),
        );

        // Remove disconnected players
        for (const [id, character] of this.characters) {
            if (!activeIds.has(id)) {
                character.destroy();
                this.characters.delete(id);
                this.scores.delete(id);
            }
        }

        // Add new players
        players
            .filter((player) => player.isConnected)
            .forEach((player, index) => {
                if (this.characters.has(player.playerId)) {
                    return;
                }

                const x = 180 + index * 180;
                const y = 520;

                const color = Phaser.Display.Color.HSLToColor((index * 0.19) % 1, 0.8, 0.6).color;

                const container = this.add.container(x, y);

                const body = this.add.circle(0, 0, 35, color);

                const name = this.add
                    .text(0, 55, player.name, {
                        fontSize: '18px',
                        color: '#ffffff',
                        align: 'center',
                    })
                    .setOrigin(0.5);

                const score = this.add
                    .text(0, -65, '0 jumps', {
                        fontSize: '18px',
                        color: '#ffdd55',
                    })
                    .setOrigin(0.5);

                container.add([body, name, score]);

                container.setData('scoreText', score);

                this.characters.set(player.playerId, container);

                this.scores.set(player.playerId, 0);
            });
    }

    playerJump(playerId) {
        const character = this.characters.get(playerId);

        if (!character) return;

        const score = (this.scores.get(playerId) ?? 0) + 1;

        this.scores.set(playerId, score);

        character.getData('scoreText').setText(`${score} jumps`);

        // Jump animation
        this.tweens.add({
            targets: character,
            y: 300,
            duration: 250,
            ease: 'Quad.easeOut',
            yoyo: true,
            onComplete: () => {
                character.y = 520;
            },
        });
    }

    playerMove(playerId, direction) {
        const character = this.characters.get(playerId);
        if (!character) return;

        const speed = 100;

        if (direction === 'left') {
            character.x -= speed;
        } else if (direction === 'right') {
            character.x += speed;
        }
    }
}

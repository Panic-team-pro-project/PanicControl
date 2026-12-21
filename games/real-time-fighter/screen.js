/* global Phaser */

import ArenaScene from './src/scenes/ArenaScene.js';
import MainMenuScene from './src/scenes/MainMenuScene.js';
import VictoryScene from './src/scenes/VictoryScene.js';

const config = {
    type: Phaser.AUTO,

    parent: 'game',

    backgroundColor: '#171727',

    physics: {
        default: 'arcade',
        arcade: {
            gravity: {
                x: 0,
                y: 1000,
            },
            debug: false,
        },
    },

    scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },

    scene: [MainMenuScene, ArenaScene, VictoryScene],
};

new Phaser.Game(config);

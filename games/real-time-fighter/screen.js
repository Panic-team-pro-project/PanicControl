/* global Phaser */

import ArenaScene from './src/scenes/ArenaScene.js';
import MainMenuScene from './src/scenes/MainMenuScene.js';
import VictoryScene from './src/scenes/VictoryScene.js';

const config = {
    type: Phaser.AUTO,

    parent: 'game',

    // eslint-disable-next-line no-undef
    width: window.innerWidth,
    // eslint-disable-next-line no-undef
    height: window.innerHeight,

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

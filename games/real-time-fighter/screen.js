/* global Phaser */

import ArenaScene from './src/scenes/ArenaScene.js';
import MainMenuScene from './src/scenes/MainMenuScene.js';
import VictoryScene from './src/scenes/VictoryScene.js';
import CountdownScene from './src/scenes/CountdownScene.js';
import { GameSettings } from './src/systems/GameSettings.js';

const GAME_WIDTH = 1920;
const GAME_HEIGHT = 1080;

const config = {
    type: Phaser.AUTO,

    parent: 'game',

    width: GAME_WIDTH,
    height: GAME_HEIGHT,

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
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1920,
        height: 1080,
    },

    scene: [MainMenuScene, ArenaScene, VictoryScene, CountdownScene],
};

const game = new Phaser.Game(config);
game.registry.set('gameSettings', new GameSettings());

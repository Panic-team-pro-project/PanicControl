export const controllerComponents = [
    'button',
    'dpad',
    'joystick',
    'touch',
    'text',
    'choice',
    'drawing',
    'motion',
] as const;

export const accessibilityFeatures = [
    'colorBlind',
    'textSize',
    'slowDown',
    'textToSpeech',
    'subtitles',
    'noFlashing',
    'noVibration',
] as const;

export type ControllerComponent = (typeof controllerComponents)[number];
export type AccessibilityFeature = (typeof accessibilityFeatures)[number];

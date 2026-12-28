import type { GameInfo } from '../gameManifest/index.js';
import type { catalogueCommands, catalogueFocuses } from './catalogue.js';

/** Element of the selected catalogue card that the host's controller points at. */
export type CatalogueFocus = (typeof catalogueFocuses)[number];

/** What the host asks the console to do with the focused element. */
export type CatalogueCommand = (typeof catalogueCommands)[number];

/** `catalogue_command` sent by the host's controller. */
export interface CatalogueCommandPayload {
    command: CatalogueCommand;
}

/** `catalogue_command` relayed by the server to the console. */
export interface CatalogueCommandEvent {
    command: CatalogueCommand;
    gameId: string;
    focus: CatalogueFocus;
}

/** `set_console_account` sent by the console when its account session changes. */
export interface ConsoleAccountPayload {
    signedIn: boolean;
}

/** `catalogue_selection`: the highlighted game and the focused element of its card. */
export interface CatalogueSelectionEvent {
    selectedGame: GameInfo | null;
    focus: CatalogueFocus;
}

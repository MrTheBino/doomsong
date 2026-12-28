import { DOOMSONG } from "../consts";
import { sendSocket } from "./socket.svelte";
import { warnOnNoGM } from "./ownership";

/** @import {DifficultyAdjustment} from "./roll.svelte" */

/**
 * Best guess at how often each difficulty adjustment applies. Keyed by "table id.adjustment id".
 * Anything not in here depends on the story, and is left for the players to decide.
 * @type {({[key: string]: (actor: Actor, patient: Actor | null) => number})}
 */
const GUESSES = {
    "death.resisted": (actor) => actor.getTally("death") > 0 ? 1 : 0,
    "death.hold_out": (actor) => actor.getTally("hold_out"),
    "heal.healed": (_actor, patient) => patient?.getTally("heal") > 0 ? 1 : 0,
    "heal.sturdy": (_actor, patient) => patient && patient.system.toughness.value > patient.system.toughness.max / 2 ? 1 : 0,
    "forage.party": () => Math.max(0, game.users.filter(u => !u.isGM && u.character).length - 1),
    "surgery.injuries": (_actor, patient) => Math.max(0, (patient?.injuries.length ?? 0) - 1)
};

/**
 * How often each adjustment of a table applies by default
 * @param {string} table_id
 * @param {DifficultyAdjustment[]} adjustments
 * @param {Actor} actor Who makes the check
 * @param {Actor | null} patient Who it is made on
 * @returns {({[key: string]: number})} Counts keyed by adjustment id
 */
export function guessAdjustments(table_id, adjustments, actor, patient) {
    return Object.fromEntries(adjustments.map(({ id }) => [id, GUESSES[`${table_id}.${id}`]?.(actor, patient) ?? 0]));
}

/**
 * Count something on an actor until dawn, asking the GM to do it if we may not ourselves
 * @param {Actor} actor
 * @param {string} key
 */
export async function requestTally(actor, key) {
    if (actor.isOwner) return actor.tally(key);
    warnOnNoGM(`No GM is online to keep track of this check for ${actor.name}`);
    sendSocket(DOOMSONG.socket.tally, { actor: actor.uuid, key });
}

export function onReceiveTally({ actor, key }) {
    if (game.users.activeGM?.isSelf) fromUuidSync(actor)?.tally(key);
}

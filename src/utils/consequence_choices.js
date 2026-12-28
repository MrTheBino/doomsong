import { areAdjacent } from "./gear_rules";
import { targetedTokens } from "./target.svelte";

/** @import {WeaponSummary} from "./gear_rules" */

/** What led to a consequence
 * @typedef {object} ConsequenceContext
 * @property {Actor | null} [attacker]
 * @property {TokenDocument | Actor | null} [target] Who was attacked
 * @property {WeaponSummary | null} [weapon] What was used to attack
 * @property {string} [type] The result table
 */

/** @returns {TokenDocument | null} */
function tokenOf(document) {
    if (!document) return null;
    if (document instanceof TokenDocument) return document;
    return document.token ?? document.getActiveTokens(false, true)[0] ?? null;
}

function centerOf(token) {
    let size = token.parent.grid.size;
    return { x: token.x + token.width * size / 2, y: token.y + token.height * size / 2 };
}

// Is c on the other side of b, as seen from a?
function isBehind(a, b, c) {
    let [from, at, to] = [a, b, c].map(centerOf);
    let [v, w] = [[at.x - from.x, at.y - from.y], [to.x - at.x, to.y - at.y]];
    return (v[0] * w[0] + v[1] * w[1]) / (Math.hypot(...v) * Math.hypot(...w)) > 0.7;
}

/**
 * Who else could be affected by an attack. If the positions of tokens are of no help, whoever the user targets
 * @param {("bystander" | "smaller_foe" | "behind" | "adjacent")} kind Anyone near the fight, anyone next to the target, a foe next to the target with less maximum toughness, or one directly behind it
 * @param {ConsequenceContext} context
 * @returns {TokenDocument[]}
 */
export function findVictims(kind, context) {
    let attacker = tokenOf(context.attacker);
    let target = tokenOf(context.target);
    let suitable = (t) => t != attacker && t != target && t.actor?.system.toughness;

    let near = (other) => other && [...other.parent.tokens].filter(t => suitable(t) && (!t.hidden || game.user.isGM) && areAdjacent(t, other));
    let found;
    if (kind == "bystander") {
        found = [...new Set([...(near(target) || []), ...(near(attacker) || [])])];
    } else if (kind == "adjacent") {
        found = near(target) || [];
    } else {
        found = (near(target) || []).filter(t => t.disposition == target.disposition);
        if (kind == "smaller_foe") found = found.filter(t => t.actor.system.toughness.max < target.actor.system.toughness.max);
        if (kind == "behind") found = found.filter(t => attacker && attacker.parent == t.parent && isBehind(attacker, target, t));
    }
    return found.length ? found : targetedTokens().map(t => t.document).filter(suitable);
}

/**
 * The weapons that could be lost or broken in a fumble
 * @param {Actor} actor
 * @param {ConsequenceContext} context
 * @returns {Item[]}
 */
export function fumbledWeapons(actor, context) {
    let used = Array.from(actor.items.svelte.values()).find(i => i.id == context.weapon?.id);
    if (used) return [used];
    if (context.weapon) return []; // Fists, or it is already gone
    return heldItems(actor).filter(i => i.type == "weapon");
}

/** 
 * What someone may be holding
 * @param {Actor} actor
 * @returns {Item[]}
 */
export function heldItems(actor) {
    return Array.from(actor.items.svelte.values()).filter(i => i.system.ready && (i.type == "weapon" || i.system.is_shield));
}

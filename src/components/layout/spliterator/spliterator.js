import RollTag from "./RollTag.svelte";
import NullTag from "./NullTag.svelte";
import { readAttackText } from "../../../utils/attack_text";
import { readEffects } from "../../../utils/effect_text";

/**
 * A unit that turns text into component-izable tokens
 * @typedef {object} Spliterator
 * @property {RegExp} regex A regex to apply
 * @property {(match: RegExpExecArray) => SpliterateResult} callback Callback to call on regex matches. Has access to the entire text via match.input
 * })}
 */

/**
 * Result of a mixer
 * @typedef {object} SpliterateResult
 * @property {Component} component The component to instantiate
 * @property {object} props Props to pass the component
 * })}
 */

/** Spliterates
 * 
 * @param {string} text 
 * @param {Spliterator[]} spliterators 
 * @returns {Array<SpliterateResult>} result after calling all mixers. Even plain strings can be just a a NullTag
 */
export function componentize(text, spliterators) {
    if (spliterators.length == 0) {
        return [{
            component: NullTag,
            props: { text }
        }];
    }
    let current = spliterators[0];
    let global = new RegExp(current.regex.source, "g" + current.regex.flags.replace("g", ""));
    let result = [];
    let end = 0; // Of the previous match
    for (let match of text.matchAll(global)) {
        // Recurse on unmatched text
        result.push(...componentize(text.slice(end, match.index), spliterators.slice(1)));
        result.push(current.callback(match));
        end = match.index + match[0].length;
    }
    result.push(...componentize(text.slice(end), spliterators.slice(1)));
    return result;
}


const DAMAGE_TYPES = {
    bludgeoning: "attack_b",
    piercing: "attack_p",
    slashing: "attack_s"
};

/**
 * Work out the damage type of an attack from the sentence it is in, e.g. "makes a slashing [attack, +4]".
 * If it does not say, we use bludgeoning. This can still be changed in the roller
 * @param {RegExpExecArray} match
 * @returns {string} Id of a result table
 */
function attackType(match) {
    let before = match.input.slice(0, match.index).split(/[.!?]\s/).at(-1);
    let after = match.input.slice(match.index + match[0].length).split(/[.!?](\s|$)|\[/)[0];
    let words = /bludgeoning|piercing|slashing/gi;
    // The closest one before the attack is the best bet
    let found = before.match(words)?.at(-1) ?? after.match(words)?.[0];
    return DAMAGE_TYPES[found?.toLowerCase()] ?? "attack_b";
}

/** Turns special checks with a fixed modifier or difficulty into buttons, e.g. [attack, +3] or [fear, difficulty 7]
 * @return {Spliterator} */
export function roll_spliterator(actor) {
    return {
        regex: /\[(attacks?|corruption|death|fear|heal|impairs?|retreat|struggle|navigate|endure|forage|surgery),?\s*(?:([+-]\d+)|difficulty\s*(\d+))\]/i,
        callback: (match) => {
            let check = match[1].toLowerCase().replace(/^(attack|impair)s$/, "$1");
            let opposed = check == "attack" || check == "impair";
            let position = [match.input, match.index, match.index + match[0].length];
            return {
                component: RollTag,
                props: {
                    text: match[0],
                    actor,
                    roll_type: check == "attack" ? attackType(match) : check,
                    bonus: match[2] ? Number.parseInt(match[2]) : 0,
                    difficulty: match[3] ? Number.parseInt(match[3]) : undefined,
                    attack_text: opposed ? { ...readAttackText(...position), effects: actor.type == "npc" ? readEffects(...position, actor) : [] } : null
                }
            };
        }
    }
}
/**
 * Reminds the GM of what happens when a creature dies, according to its own abilities or those of others
 */

/** @import {Consequence} from "./roll.svelte" */

/** 
 * @typedef {object} DeathReminder
 * @property {string} name The ability it is from
 * @property {string} creature Whose ability it is
 * @property {string} text
 * @property {Consequence[]} adjacent What happens to those next to the creature
 */

// The death has to be the reason, as in "If killed, ..." but not "If damaged, it is killed"
const DEATH = /\b(?:if|when|after)\b[^.,]*\b(?:killed|dies|slain|destroyed|defeated)\b|\bit is killed\. All adjacent\b/i;
// The death of someone else
const OTHERS = /\b(?:quarry|master|cub)\b[^.,]*\b(?:dies|slain)\b|\bin (?:the|a) group\b|\bif it is destroyed\b/i;

const splitSentences = (text) => text.split(/(?<=[.!?])\s+/);

/** @returns {Consequence[]} */
function readAdjacent(text) {
    if (!/\ball adjacent (?:foes|characters|creatures)\b/i.test(text)) return [];
    let condition = text.match(/\breceive the (.+?) condition until the end of the next combat round\b/i);
    if (condition) return [{ condition: { name: condition[1], icon: "icons/svg/blind.svg", rounds: "2" } }];
    let choice = text.match(/\bmust spend (\d+) footing or lose -(\d+) toughness\b/i);
    if (choice) return [{ footing: -choice[1] }, { toughness: -choice[2] }];
    return [];
}

/**
 * @param {Actor} deceased
 * @param {Actor[]} others Everyone else around
 * @returns {DeathReminder[]}
 */
export function readDeathText(deceased, others = []) {
    let reminders = [];
    let seen = new Set();
    for (let actor of [deceased, ...others]) {
        if (actor.type != "npc") continue;
        for (let ability of actor.system.abilities) {
            let text = ability.system.sorted_ranks[0]?.text ?? "";
            let sentences = splitSentences(text);
            let at = sentences.findIndex((s, i) => {
                let reason = `${s} ${sentences[i + 1] ?? ""}`.match(DEATH);
                if (!reason || !s.includes(reason[0].split(/[.,]/)[0]) || OTHERS.test(s)) return false;
                // "If Snip is killed, Modren will also die" is not about Modren
                if (actor == deceased) return !s.toLowerCase().includes(`, ${actor.name.toLowerCase()} will also die`);
                return reason[0].toLowerCase().includes(deceased.name.toLowerCase());
            });
            if (at < 0) continue;
            text = sentences.slice(at).join(" ");
            if (seen.has(text)) continue;
            seen.add(text);
            reminders.push({ name: ability.name, creature: actor.name, text, adjacent: actor == deceased ? readAdjacent(text) : [] });
        }
    }
    return reminders;
}

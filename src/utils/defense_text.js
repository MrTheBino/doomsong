/**
 * Reads how creatures shrug off attacks from the text of their abilities, for example
 * "The gloamer ignores all bludgeoning and piercing [attacks]. If it would take slashing damage, it instead loses -1 toughness."
 */

/** @import {AttackMetadata} from "../apps/dodge_prompt.svelte" */
/** @import {Consequence} from "./roll.svelte" */

import { consequenceLabel } from "./consequence_labels";
import { readResist, readVenom, tidy } from "./effect_text";

/** Plain data, as it is sent to other clients along with the attack
 * @typedef {object} DefenseRule
 * @property {("ignore" | "instead" | "double_dodge" | "no_death" | "no_injury" | "touch" | "note")} id
 * @property {string} name The ability it is from
 * @property {string} text What the ability says
 * @property {boolean} active Whether it applies unless someone says otherwise. False if it depends on something we can't know
 * @property {string[]} [types] The attack types it is about. Defaults to all
 * @property {("light" | "non_heavy" | "unarmed" | "metal")} [weapon] The kind of weapons it is about. Defaults to all, and to attacks without a weapon
 * @property {boolean} [single] Only about attacks on a single creature
 * @property {{toughness?: number, footing?: number, min?: number, dead?: boolean} | null} [loss] What happens to the creature
 * @property {Consequence[]} [attacker] What happens to the attacker. Without labels
 * @property {("damage" | "death" | "skull" | "hit" | "always")} [on] When to show a note
 */

const TYPES = { bludgeoning: "attack_b", piercing: "attack_p", slashing: "attack_s" };
const ALL_TYPES = [...Object.values(TYPES), "attack_i"];
const TYPE = "(?:bludgeoning|piercing|slashing)";
const TYPE_LIST = `(${TYPE}(?:(?:,? and |,? or |, )${TYPE})*)`;
const PRONOUN = "(?:it|he|she|they)";

const typesIn = (text) => Object.keys(TYPES).filter(t => text.toLowerCase().includes(t)).map(t => TYPES[t]);

// Turn a match into the special parts of a rule. Tested against each sentence
const SENTENCES = [
    [new RegExp(`\\bignores? (?:any |all )?${TYPE_LIST} (?:\\[attacks?\\]|damage)`, "i"), (m) => ({ id: "ignore", types: typesIn(m[1]) })],
    [new RegExp(`\\bignores? (?:any |all )?damage from non-(${TYPE}) \\[attacks?\\]`, "i"), (m) => ({ id: "ignore", types: ALL_TYPES.filter(t => !typesIn(m[1]).includes(t)) })],
    [/\bignores? (?:any |all )?(?:\[attacks?\]|damage) (?:made|caused|dealt) (?:with|by) (?:an? )?(light|non-heavy) weapons?/i, (m) => ({ id: "ignore", weapon: m[1].toLowerCase().replace("-", "_") })],
    [/\bimmune to physical harm\b|\bcan only be (?:harmed|damaged) by\b/i, () => ({ id: "ignore" })],
    [/\bcannot be targeted by any effect or \[attack\] that targets a single creature/i, () => ({ id: "ignore", single: true })],
    [new RegExp(`\\bwould (?:take|suffer) ${TYPE_LIST} damage, ${PRONOUN} instead loses? -?(\\d+) (toughness|footing)`, "i"), (m) => ({ id: "instead", types: typesIn(m[1]), loss: { [m[3].toLowerCase()]: -m[2] } })],
    [new RegExp(`\\bsuffers (?:damage from an? )?${TYPE_LIST} (?:damage|\\[attack\\]),.* but no further effect`, "i"), (m) => ({ id: "instead", types: typesIn(m[1]), loss: null })],
    [/\beach footing (?:that )?an? .* spends to dodge an \[attack\] increases the difficulty by 2/i, () => ({ id: "double_dodge" })],
    [new RegExp(`\\bwould resist \\[death\\], ${PRONOUN} instead loses? -?(\\d+) toughness`, "i"), (m) => ({ id: "no_death", loss: { toughness: -m[1] } })],
    [/\bdoes not have to resist \[death\] when\b/i, () => ({ id: "note", on: "death" })],
    [/\bunarmed \[attack\] against\b.*\blose\b/i, () => ({ id: "note", on: "always", weapon: "unarmed", attacker: [{ toughness: -1 }] })],
    [/\btouched by a creature or metal weapon, the wielder loses D6 toughness/i, () => ({ id: "touch", on: "hit", weapon: "metal", attacker: [{ toughness: "-1d6" }] })],
    [/^touching\b.*\brequires\b.*\bresist \[|^those who touch\b.*\bresist \[|\bcreatures that touch it must resist \[/i, (m, sentence, name) => ({ id: "touch", on: "hit", attacker: [readResist(tidy(sentence), name)] })],
    [/\bwho touch it are exposed to this toxin\b/i, () => ({ id: "touch", on: "hit", attacker: [{ venom: true }] })],
    [/\battack\] against\b[^,]*\bcritically fails\b/i, () => ({ id: "note", on: "skull" })],
    [/^when\b[^,]*\bloses toughness due to an \[attack\], \w+ loses an extra toughness/i, () => ({ id: "note", on: "damage", loss: { toughness: -1 } })],
    [/^(?:if|when|whenever)\b(?! an? )(?![^,]*\b(?:target|foe|character)\b)[^,]*\b(?:(?:suffers?|takes?)\b[^,]*\bdamage\b|is damaged\b[^,]*)/i, (m, sentence) => ({
        id: "note",
        on: "damage",
        types: typesIn(m[0]).length ? typesIn(m[0]) : undefined,
        loss: /, \w+ is (?:immediately )?killed\b/i.test(sentence) ? { dead: true } : undefined,
        attacker: /\bthe weapon that dealt it is destroyed\b/i.test(sentence) ? [{ weapon_fate: "break" }] : undefined
    })]
];

// These need more than one sentence. Tested against the entire text
const ABILITIES = [
    [/\b(?:does|will) not suffer damage\b.*\binstead, \w+ loses -?(\d+) toughness\b.*\bto a min(?:imum)? of (\d+)/i, (m) => ({ id: "instead", loss: { toughness: -m[1], min: Number(m[2]) } })],
    [/\bignores injuries\..*\bloses an extra toughness instead\b/i, () => ({ id: "no_injury", loss: { toughness: -1 } })]
];

/**
 * All we can find in the text of one ability
 * @param {string} name Name of the ability
 * @param {string} text
 * @param {string} [creature] Name of the creature
 * @returns {DefenseRule[]}
 */
export function readDefenseText(name, text, creature = "") {
    for (let [regex, make] of ABILITIES) {
        let match = text.match(regex);
        if (match) return [{ name, text, active: true, ...make(match) }];
    }
    let rules = [];
    for (let sentence of text.split(/(?<=[.!?])\s+/)) {
        for (let [regex, make] of SENTENCES) {
            let match = sentence.match(regex);
            if (!match) continue;
            let rule = { name, text: sentence, active: true, ...make(match, sentence, name) };
            // "If a lythe's body is made of twigs, it ignores piercing [attacks]" is true for a "Lythe of Twigs"
            let condition = rule.id == "ignore" && sentence.slice(0, match.index).match(/\bif\b.*/i)?.[0];
            if (condition) {
                let kind = creature.toLowerCase().split(" of ")[1];
                rule.active = !!kind && condition.toLowerCase().includes(kind);
            }
            rules.push(rule);
            break;
        }
    }
    return rules;
}

/**
 * The rules of a creature that matter for an attack. Players keep track of their own abilities
 * @param {Actor} defender
 * @param {AttackMetadata} attack
 * @returns {DefenseRule[]}
 */
export function defensesAgainst(defender, attack) {
    if (defender.type != "npc") return [];
    let properties = attack.weapon?.properties;
    let venom = null;
    return defender.system.abilities
        .flatMap(a => readDefenseText(a.name, a.system.sorted_ranks[0]?.text ?? "", defender.name))
        .filter(rule => {
            if (rule.single) return !attack.area; // Also protects from [impair]
            if (rule.id == "touch") {
                if (properties?.includes("ranged")) return false;
                // Whether claws and the like count is up to the defender
                let bare = attack.type == "impair" || !!properties?.includes("unarmed");
                if (!bare && properties && rule.weapon != "metal") return false;
                rule.active = bare;
                rule.attacker = rule.attacker.map(c => c.venom ? (venom ??= readVenom(defender))?.resist : c).filter(c => c);
                return true;
            }
            if (!attack.type?.startsWith("attack")) return false;
            if (rule.types && !rule.types.includes(attack.type)) return false;
            // The claws of another creature are no weapons
            if (rule.weapon == "non_heavy") return !!properties && !properties.includes("heavy");
            if (rule.weapon) return !!properties?.includes(rule.weapon);
            return true;
        });
}

/**
 * Change what an attack does to its target
 * @param {DefenseRule[]} rules Those that apply
 * @param {string} key The result of the attack
 * @param {Consequence[]} consequences What would happen without them
 * @returns {{consequences: Consequence[], notes: DefenseRule[]}} What does happen, and the rules to remind everyone of
 */
export function applyDefenses(rules, key, consequences) {
    let notes = rules.filter(r => r.on == "always" || r.on == key || (r.on == "hit" && !["skull", "under"].includes(key)));
    if (!consequences.length) return { consequences, notes };

    let find = (id) => rules.find(r => r.id == id);
    let asConsequence = ({ min, ...loss }) => ({ ...loss, min_toughness: min, label: consequenceLabel(loss) });

    let ignore = find("ignore");
    if (ignore) return { consequences: [], notes: [ignore, ...notes] };

    let instead = find("instead");
    // A critical does not deal damage but defeats outright, unless the creature can't be brought down like this at all
    if (instead && (key != "crest" || instead.loss?.min != null)) {
        return { consequences: instead.loss ? [asConsequence(instead.loss)] : [], notes: [instead, ...notes] };
    }

    for (let [id, applies] of [["no_injury", c => c.injury], ["no_death", c => c.resist_death]]) {
        let rule = find(id);
        if (!rule || !consequences.some(applies)) continue;
        consequences = [...consequences.filter(c => !applies(c)), asConsequence(rule.loss)];
        notes.push(rule);
    }
    for (let rule of rules) {
        if (rule.on == "damage" || (rule.on == "death" && consequences.some(c => c.resist_death))) {
            notes.push(rule);
            if (rule.loss) consequences = [...consequences, asConsequence(rule.loss)];
        }
    }
    return { consequences, notes };
}

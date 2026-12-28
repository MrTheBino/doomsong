/**
 * Reads the special rules of an attack from the text around it, for example
 * "bites in a slashing [attack, +10]. Any footing spent to dodge this attack is doubled."
 */

/** @import {AttackEffect} from "./effect_text" */

/** A special rule of an attack. Labels are at DS.attack.rules.<id>
 * @typedef {object} AttackRule
 * @property {("hasty" | "focused" | "double_footing" | "ignore_protection" | "no_defense" | "no_dodge" | "no_block" | "heavy_damage" | "undefended_focused" | "avoidable" | "repeat")} id
 * @property {string} [when] The condition under which it applies, as written in the text. If missing, it always does
 * @property {number} [value] How much footing it takes to avoid the attack, or how often it is repeated
 * @property {boolean} [needs_shield] Whether it can only be avoided with a shield
 */

/** 
 * @typedef {object} AttackText
 * @property {AttackRule[]} rules
 * @property {number} max_targets How many foes this can be made against. Can be infinite
 * @property {AttackEffect[]} [effects] What else it does. See effect_text.js
 */

const NUMBERS = { two: 2, three: 3, four: 4 };

// Applies to the attack itself, and not e.g. to the target's attempt to resist [death]
const RULES = [
    ["hasty", /\b(?:check|attack\]?|this)\s+(?:is|becomes)\s+hasty\b/i],
    ["focused", /\b(?:check|attack\]?|this)\s+(?:is|becomes)\s+focused\b/i],
    ["double_footing", /\bfooting spent\b[^.]*\bdoubled\b|\beach footing spent to dodge\b[^.]*\bby 2\b/i],
    ["ignore_protection", /\bignores?\s+(?:any\s+|all\s+)?protection\b/i],
    ["no_defense", /\bcannot (?:dodge or block|be (?:dodged or blocked|blocked or dodged))\b/i],
    ["no_dodge", /\bcannot (?:dodge(?! or block)|be dodged(?! or blocked))\b/i],
    ["no_block", /\bcannot (?:block|be blocked(?! or dodged))\b/i],
    ["heavy_damage", /\bcan (?:also )?deal heavy damage\b/i],
    ["avoidable", /\bmay spend (\d+) footing to (?:dodge|ignore|avoid) (?:the|this) \[?attack\]? (?:entirely|completely)/i]
];

const splitSentences = (text) => text.split(/(?<=[.!?])\s+/);

/**
 * @param {string} text The entire text
 * @param {number} start Where the attack starts, e.g. the position of "[attack, +3]"
 * @param {number} end Where it ends
 * @returns {AttackText}
 */
export function readAttackText(text, start, end) {
    let before = splitSentences(text.slice(0, start)).at(-1);
    // Whatever follows belongs to this attack, until there is another one
    let after = text.slice(end).split(/\[(?:attack|impair)s?,?\s*[+-]\d+\]/i)[0];
    let sentences = splitSentences(`${before}[attack]${after}`);

    /** @type {AttackRule[]} */
    let rules = [];
    // As in "makes a hasty slashing [attack, +3]"
    let mode = before.match(/\b(hasty|focused)\b[^,;.[]*$/i);
    if (mode) rules.push({ id: mode[1].toLowerCase() });

    for (let sentence of sentences) {
        for (let [id, regex] of RULES) {
            let match = sentence.match(regex);
            if (!match || rules.some(r => r.id == id)) continue;
            let rule = { id };
            let clause = sentence.slice(0, match.index);
            let condition = (clause.match(/\bif\b.*(?=,)/i) ?? clause.match(/\bif\b.*(?=\s(?:they|it|the \w+)\s*$)/i))?.[0];
            if (id == "avoidable") {
                rule.value = Number.parseInt(match[1]);
                rule.needs_shield = /\bhas a shield\b/i.test(condition ?? "");
                if (rule.needs_shield) condition = null; // We can check this one ourselves
            }
            if (id == "focused" && /\bdoes not spend (?:any )?footing\b/i.test(condition ?? "")) {
                rule.id = "undefended_focused"; // Known as soon as the target defends itself
                condition = null;
            }
            if (condition) rule.when = condition;
            rules.push(rule);
        }
    }

    // As in "making two piercing [attacks, +4]"
    let repeat = /^\[attacks/i.test(text.slice(start)) && before.match(/\b(two|three|four)\s+(?:\w+\s+){0,2}$/i);
    if (repeat) rules.push({ id: "repeat", value: NUMBERS[repeat[1].toLowerCase()] });

    let max_targets = 1;
    for (let sentence of sentences) {
        let some = sentence.match(/\b(two|three|four)\s+(?:(?:adjacent|nearby)\s+)?(?:foes|enemies|characters|creatures|targets)\b/i);
        let all = /\b(?:against|targets?)\s+(?:each|every|all|any number of)\b/i.test(sentence);
        if (some) max_targets = NUMBERS[some[1].toLowerCase()];
        else if (all) max_targets = Infinity;
        if (max_targets > 1) break;
    }

    return { rules, max_targets };
}

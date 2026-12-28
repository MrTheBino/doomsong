import { loc } from "./loc";

/** @import {Consequence} from "./roll.svelte" */

// "-1d6" is easier to read as "D6". Those who critically fail roll twice
function readable(value) {
    if (typeof value != "string") return value;
    let twice = value.match(/^-?2(d\d+)k[hl]1$/i);
    if (twice) return game.i18n.format("DS.consequence.label.worse", { value: twice[1].toUpperCase() });
    return value.replace(/^-?1?d/i, "D");
}

/**
 * Describe a consequence that was read from the text of a creature. Those from result tables bring their own label
 * @param {Consequence} consequence
 * @returns {string}
 */
export function consequenceLabel(consequence) {
    let format = (key, data) => game.i18n.format(`DS.consequence.label.${key}`, data);
    let parts = [];
    for (let key of ["toughness", "footing", "toughness_max"]) {
        let value = consequence[key];
        if (!value) continue;
        let gain = value > 0;
        parts.push(value <= -999 ? format(`all_${key}`) : format(`${gain ? "gain" : "lose"}_${key}`, { value: `${gain ? "+" : ""}${readable(value)}` }));
    }
    if (consequence.dead) parts.push(format("dead"));
    if (consequence.check) parts.push(format("check", { check: loc(`DS.rolls.${consequence.check}.label`), difficulty: consequence.difficulty }));
    if (consequence.injury) parts.push(format("injury", { name: consequence.injury.name }));
    if (consequence.condition) {
        let { name, rounds, lasts, drain } = consequence.condition;
        let details = [
            rounds && format("rounds", { value: readable(rounds) }),
            lasts && format(lasts.unit, { value: readable(lasts.formula) }),
            drain && format("drain", { value: drain }),
        ].filter(d => d);
        parts.push(format("condition", { name }) + (details.length ? ` (${details.join(", ")})` : ""));
    }
    if (consequence.suffer) parts.push(format(`suffer.${consequence.suffer}`));
    for (let key of ["steal", "drop_held", "worn_armor", "blocked_with", "weapon_fate"]) {
        if (consequence[key]) parts.push(format(key));
    }
    if (consequence.announce) parts.push(format(`announce_${consequence.announce}`));
    return parts.join(", ");
}

/** 
 * @param {Consequence[]} consequences
 * @returns {Consequence[]} The same, but with labels
 */
export function withLabels(consequences) {
    return (consequences ?? []).map(c => c.label ? c : { ...c, label: consequenceLabel(c) });
}

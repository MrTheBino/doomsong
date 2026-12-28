/**
 * Reads what else the attacks of a creature do from the text around them, for example
 * "bites in a piercing [attack, +4]. If this causes damage, the target must resist [corruption, difficulty 4] against lethal poison."
 */

/** @import {Consequence} from "./roll.svelte" */

/** Something that happens in addition to the usual result. Plain data, as it is sent to other clients along with the attack
 * @typedef {object} AttackEffect
 * @property {string} name The move or ability it is from
 * @property {string} text What it says
 * @property {("damage" | "no_damage" | "success" | "blocked")[]} on When it happens. One of them is enough
 * @property {Consequence[]} target What happens to the target. These have no labels yet, see consequence_labels.js
 * @property {Consequence[]} attacker What happens to the attacker
 * @property {boolean} [replaces] Whether it happens instead of the usual result
 * @property {ImpairKind[]} [impairs] What an [impair] achieves. If missing, it can be anything
 */

/** @typedef {("topple" | "pin" | "blind" | "push" | "steal" | "disarm")} ImpairKind */

const ALL = -999;
const DAMAGE_TYPES = { bludgeoning: "attack_b", piercing: "attack_p", slashing: "attack_s" };

const IMPAIRS = {
    steal: /\b(?:steals?|tear a hank of hair)\b/i,
    disarm: /\bdisarms?\b/i,
    blind: /\bblind(?:s|ing)?\b/i,
    pin: /\b(?:grab(?:s|bed|bing)?|pin(?:s|ned|ning)?|swallow(?:s|ed)?|fuses?|captured|grow (?:around|into))\b/i,
    topple: /\b(?:topples?|toppling|knocks? them down)\b/i,
    push: /\b(?:push(?:es|ing)?|drag(?:s|ged|ging)?|flings?|hurls?)\b/i
};

// The part of a sentence that says when something happens
const TRIGGERS = [
    [["no_damage"], /\bif (?:this|it) (?:does not damage|fails to damage|does not (?:cause|deal) damage)[^,]*,\s*/i],
    [["blocked", "damage"], /\bif this is blocked or causes damage,\s*/i],
    [["blocked"], /\bif (?:the target blocks the attack|this is successfully blocked[^,]*|blocked with [^,]*),\s*/i],
    [["damage"], /\bif (?:this|it|(?:this |the )?\[?attack\]?)\s*(?:(?:causes|deals|does) damage|damages)\b[^,;]*,\s*/i],
    [["damage"], /^anyone who suffers damage\s*/i],
    [["success"], /\b(?:on (?:a )?success|if (?:it is )?successful|if (?:it|they|she|he) succeeds?),\s*/i],
    // "tries to [impair] a foe, blinding them on a success"
    [["success"], /^.*\[impair\][^,]*,\s*(?=\w+ing\b.*\bon (?:a )?success\b)/i]
];

// Same for the abilities of a creature, which affect any of its attacks
const ABILITY_TRIGGERS = [
    [["damage"], /\bcauses damage using an \[attack\],\s*/i],
    [["damage"], /\bwho suffer damage from this \w+\s+(?=must)/i],
    [["damage"], /^after losing toughness to this [\w ]+,\s*/i],
    [["success"], /^foes this \w+ touches\s+(?=must)/i]
];

const RESIST = /\bresist \[(corruption|death), difficulty (\d+)\](.*)/i;

// References to a page are of no use here, and full of dots
export function tidy(text) {
    return text.replace(/\s*\([^()]*\)/g, "").replace(/\s*(?:\bfound )?\bon p(?:age|\.)\s*\d+/g, "").replace(/\s+/g, " ").trim();
}

const splitSentences = (text) => text.split(/(?<=[.!?])\s+/);
// "D6" or "-1" to what we can roll or add
const amount = (text, sign) => /d/i.test(text) ? `${sign < 0 ? "-" : ""}1${text.toLowerCase()}` : sign * Number.parseInt(text);

/**
 * What happens according to a part of a sentence
 * @param {string} text
 * @param {"target" | "attacker"} subject Who "it" is, if in doubt
 * @returns {{target: Consequence[], attacker: Consequence[]}}
 */
function readOutcomes(text, subject = "target") {
    let result = { target: [], attacker: [] };
    let add = (who, consequence) => result[who].push(consequence);

    for (let m of text.matchAll(/(?:\b(she|he|target|foe|character|they)\s+)?(?:must )?\bloses? (all|(?:an )?(?:additional |extra )?-?(?:d6|\d+))(?: additional)?( max)? (toughness|footing)/gi)) {
        let who = /^(she|he)$/i.test(m[1] ?? "") ? "attacker" : (m[1] && !/they/i.test(m[1]) ? "target" : subject);
        let value = m[2].toLowerCase() == "all" ? ALL : amount(m[2].match(/d6|\d+/i)[0], -1);
        add(who, { [m[3] ? "toughness_max" : m[4].toLowerCase()]: value });
    }
    for (let m of text.matchAll(/\b(?:re)?gains? (?:either )?\+(\d+) (toughness|footing)/gi)) {
        add("attacker", { [m[2].toLowerCase()]: Number(m[1]) });
    }

    let gained = text.match(/\bgains? the (.+?)(?: (condition|injury|ability)\b(?: for D6 (days|hours))?|[.,;]|$)/i);
    if (gained) {
        let [, name, kind, unit] = gained;
        if (kind == "injury") add("target", { injury: { name: name == "Missing Eye" ? `${name} (perm)` : name } });
        else add("target", { condition: { name, ...(unit ? { lasts: { formula: "1d6", unit } } : {}) } });
    }
    let doom = text.match(/\bin D6 rounds, die and become a (.+?)[.,;]?$/i);
    if (doom) add("target", { condition: { name: doom[1][0].toUpperCase() + doom[1].slice(1), rounds: "1d6", fatal: true, incurable: true } });
    let disease = text.match(/\bcontract (.+?)[.,;]?$/i);
    if (disease) add("target", { condition: { name: disease[1][0].toUpperCase() + disease[1].slice(1) } });

    if (/\b(?:foe|character|target) is (?:immediately )?killed\b/i.test(text)) add("target", { dead: true });
    let suffers = text.match(/\bsuffers? (bludgeoning|piercing|slashing) damage\b/i);
    if (suffers) add("target", { suffer: DAMAGE_TYPES[suffers[1].toLowerCase()] });
    if (/\barmour worn by the target is destroyed\b/i.test(text)) add("target", { worn_armor: "destroy" });
    if (/\bthat object is destroyed\b/i.test(text)) add("target", { blocked_with: "destroy" });
    if (/\bhas grabbed the foe\b/i.test(text)) add("target", { condition: { name: "Pinned", icon: "icons/svg/anchor.svg" } });
    if (/\btake an opportunity action against\b/i.test(text)) add("attacker", { announce: "opportunity" });
    let entry = text.match(/\bresolve the (.+?) (?:result|entry) on the damage table\b/i);
    if (entry) add("target", { table_entry: entry[1] });
    return result;
}

/**
 * The check someone has to make against a poison or something worse
 * @param {string} text
 * @param {string} name What to call it, if it has effects we can't put into numbers
 * @param {string} [failure] What happens on a failure, if it is not part of the text
 * @returns {Consequence | null}
 */
export function readResist(text, name, failure = null) {
    let match = text.match(RESIST);
    if (!match) return null;
    let [, check, difficulty, rest] = match;
    let on_fail = [];
    if (/^ against lethal poison/i.test(rest)) {
        on_fail = [{ toughness: "-1d6" }];
    } else if (failure ?? /^,? or\b/i.test(rest)) {
        on_fail = readOutcomes(failure ?? rest).target;
        if (failure && !on_fail.length) {
            let days = failure.match(/\bfor the next D6 (days|hours)\b/i);
            on_fail = [{ condition: { name, ...(days ? { lasts: { formula: "1d6", unit: days[1] } } : {}) } }];
        }
    }
    return { check: check.toLowerCase(), difficulty: Number(difficulty), on_fail };
}

/**
 * What the venom or toxin of a creature does
 * @param {Actor} actor
 * @returns {{name: string, text: string, resist: Consequence} | null}
 */
export function readVenom(actor) {
    let abilities = actor.system.abilities.map(a => ({ name: a.name, text: tidy(a.system.sorted_ranks[0]?.text ?? "") }));
    let notes = tidy(String(actor.system.notes ?? "").replace(/<[^>]+>/g, " "));
    for (let { name, text } of abilities.filter(a => /\b(venom|toxin)$/i.test(a.name))) {
        for (let source of [text, notes]) {
            let sentences = splitSentences(source);
            let at = sentences.findIndex(s => /\b(?:venom|toxin|touch)\b/i.test(s) && RESIST.test(s));
            if (at < 0) continue;
            let failure = sentences[at + 1]?.match(/^If they fail this check, (.*)/i);
            let resist = readResist(sentences[at], name, failure?.[1]);
            return { name, text: [sentences[at], ...(failure ? [sentences[at + 1]] : [])].join(" "), resist };
        }
    }
    return null;
}

/** 
 * @param {string} name
 * @param {string[]} sentences The first one says when it happens, the others go on about it
 * @param {[string[], RegExp][]} triggers
 * @param {Actor} actor
 * @returns {AttackEffect | null}
 */
function readEffect(name, sentences, triggers, actor) {
    let [sentence, ...others] = sentences;
    let found = triggers.map(([on, regex]) => ({ on, match: sentence.match(regex) })).find(t => t.match);
    if (!found) return null;
    let { on, match } = found;
    let clause = sentence.slice(match.index + match[0].length);
    /** @type {AttackEffect} */
    let effect = { name, text: sentences.join(" "), on, target: [], attacker: [] };
    if (/\binstead of (?:the usual result|checking a damage table)|\brather than -1\b|\b(?:foe|character) is (?:immediately )?killed\b/i.test(clause)) effect.replaces = true;
    if (/^resolve the\b/i.test(clause)) effect.replaces = true;

    let self = on.includes("no_damage") || (on.length == 1 && on[0] == "blocked");
    let pinned = {};
    for (let [i, text] of [clause, ...others].entries()) {
        let every = text.match(/\bloses? -(\d+) toughness at the end of (?:every|each) (?:combat )?round/i);
        let escape = text.match(/\[struggle, difficulty (\d+)\]/i);
        if (every) pinned.drain = Number(every[1]);
        if (escape) pinned.escape = Number(escape[1]);
        // Whatever comes later is left to the text
        if (every || /\bat the end of\b|\bwhen pulled free\b|\bif either\b/i.test(text)) continue;
        if (i > 0 && !/^(?:they|if the target is not wearing)\b/i.test(text)) continue;

        let resist = readResist(text, name);
        if (resist) {
            if (resist.check == "corruption" && on.includes("damage") && !resist.on_fail.length && /^On failure, /i.test(others[i] ?? "")) {
                resist = readResist(text, name, others[i].replace(/^On failure, /i, ""));
            }
            effect.target.push(resist);
            continue;
        }
        if (/\bsuffers the effects of \w+ venom\b/i.test(text)) {
            let venom = readVenom(actor);
            if (!venom) continue;
            effect.target.push(venom.resist);
            effect.text += ` ${venom.text}`;
            continue;
        }
        let outcomes = readOutcomes(text, self ? "attacker" : "target");
        effect.target.push(...outcomes.target);
        effect.attacker.push(...outcomes.attacker);
    }

    if (on.includes("success") && triggers == TRIGGERS) {
        effect.impairs = Object.keys(IMPAIRS).filter(kind => IMPAIRS[kind].test(clause));
        // They end up lying down either way
        if (effect.target.some(c => c.footing == ALL)) effect.impairs = effect.impairs.filter(k => k != "topple" && k != "push");
        if (effect.impairs.includes("pin")) {
            effect.target.push({ condition: { name: "Pinned", icon: "icons/svg/anchor.svg", ...pinned } });
        } else if (pinned.drain) {
            // Dragged somewhere unpleasant
            effect.impairs = ["pin"];
            effect.target.push({ condition: { name: "Pinned", icon: "icons/svg/anchor.svg", ...pinned } });
        }
        if (effect.impairs.includes("steal")) effect.target.push({ steal: true });
        if (effect.impairs.includes("disarm")) effect.target.push({ drop_held: true });
    }
    return effect;
}

/**
 * The effects of a single attack
 * @param {string} text The entire text
 * @param {number} start Where the attack starts, e.g. the position of "[attack, +3]"
 * @param {number} end Where it ends
 * @param {Actor} actor Who makes it
 * @returns {AttackEffect[]}
 */
export function readEffects(text, start, end, actor) {
    let check = /^\[impair/i.test(text.slice(start)) ? "[impair]" : "[attack]";
    let before = splitSentences(text.slice(0, start)).at(-1);
    // Whatever follows belongs to this attack, until there is another one
    let after = text.slice(end).split(/\[(?:attack|impair)s?,?\s*[+-]\d+\]/i)[0];
    let sentences = splitSentences(tidy(`${before}${check}${after}`));

    let moves = Object.values(actor.system.moves ?? {}).flatMap(m => Object.values(m));
    let name = moves.find(m => m.text == text)?.name ?? "";

    let is_trigger = (s) => TRIGGERS.some(([_, regex]) => regex.test(s));
    let effects = [];
    for (let i = 0; i < sentences.length; i++) {
        if (!is_trigger(sentences[i])) continue;
        let next = i + 1;
        while (next < sentences.length && !is_trigger(sentences[next]) && !/^This\b/.test(sentences[next])) next++;
        effects.push(readEffect(name, sentences.slice(i, next), TRIGGERS, actor));
    }
    return effects;
}

/**
 * The abilities of a creature that add something to all of its attacks
 * @param {Actor} actor
 * @returns {AttackEffect[]}
 */
export function readAbilityEffects(actor) {
    if (actor.type != "npc") return [];
    return actor.system.abilities
        .map(a => {
            let sentences = splitSentences(tidy(a.system.sorted_ranks[0]?.text ?? ""));
            let at = sentences.findIndex(s => ABILITY_TRIGGERS.some(([_, regex]) => regex.test(s)));
            return at < 0 ? null : readEffect(a.name, sentences.slice(at), ABILITY_TRIGGERS, actor);
        })
        .filter(e => e);
}

// If someone critically fails, everything they roll while resolving it is rolled twice, taking the worse
function worseFormula(formula, low = false) {
    return typeof formula == "string" ? formula.replace(/\b1(d\d+)\b/g, `2$1k${low ? "l" : "h"}1`) : formula;
}

/**
 * @param {Consequence} consequence
 * @returns {Consequence}
 */
export function worsen(consequence) {
    let result = { ...consequence, toughness: worseFormula(consequence.toughness) };
    let { lasts, rounds, fatal } = consequence.condition ?? {};
    if (lasts) result.condition = { ...consequence.condition, lasts: { ...lasts, formula: worseFormula(lasts.formula) } };
    if (rounds) result.condition = { ...result.condition, rounds: worseFormula(rounds, fatal) };
    return result;
}

const MISSES = ["skull", "under"];
// What counts as damage
const harms = (c) => c.toughness || c.injury || c.resist_death || c.suffer || c.dead;
// The usual results of an [impair], see roll_types.json
const IMPAIR_RESULTS = {
    topple: (c) => c.footing && !c.condition,
    blind: (c) => c.condition?.name == "Blinded"
};

/**
 * Add the effects of an attack to its usual result
 * @param {AttackEffect[]} effects
 * @param {object} result
 * @param {string} result.key The result of the attack
 * @param {boolean} result.is_attack False for [impair]
 * @param {boolean} result.blocked Whether the target used a shield
 * @param {Consequence[]} consequences What usually happens to the target
 * @param {(label: string) => Consequence[]} findEntry Finds an entry on the damage tables by its label
 * @returns {{target: Consequence[], attacker: Consequence[], notes: AttackEffect[]}}
 */
export function applyEffects(effects, { key, is_attack, blocked }, consequences, findEntry) {
    let hit = !MISSES.includes(key);
    let state = {
        damage: is_attack && hit && consequences.some(harms),
        success: hit,
        blocked
    };
    state.no_damage = is_attack && !state.damage;
    let notes = effects.filter(e => e.on.some(o => state[o]));

    let usual = consequences;
    // There is nothing worse than a critical, though
    if (is_attack && key != "crest" && notes.some(e => e.replaces)) usual = [];
    let impairs = notes.find(e => e.impairs)?.impairs;
    if (!is_attack && impairs) {
        // Critically pushing or grabbing someone topples them, too
        let kinds = key == "crest" && impairs.some(k => ["push", "pin"].includes(k)) ? [...impairs, "topple"] : impairs;
        usual = consequences.filter(c => kinds.some(k => IMPAIR_RESULTS[k]?.(c)));
    }
    let added = notes.flatMap(e => e.target).flatMap(c => c.table_entry ? findEntry(c.table_entry) : [c]);
    return { target: [...usual, ...added], attacker: notes.flatMap(e => e.attacker), notes };
}

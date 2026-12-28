/**
 * What the properties of weapons and armor do. Labels and tooltips are at DS.properties.<weapon | armor>.<key>
 */

export const WEAPON_PROPERTIES = ["heavy", "light", "improvised", "unarmed", "reach", "two_handed", "ranged", "reload", "castle_forged"];
export const ARMOR_PROPERTIES = ["ill_fitting", "decayed", "castle_forged", "light", "heavy", "piecemeal", "slash_resistant"];

/** What a roll needs to know about the weapon it is made with. Plain data, as it is sent to other clients
 * @typedef {object} WeaponSummary
 * @property {string | null} id Null for weapons that do not exist as an item, such as fists
 * @property {string} name
 * @property {string[]} properties
 */

/**
 * Pick known properties out of a comma separated text, as they used to be written into the tags of an item.
 * "Castle-forged (+1), light, engraved" gives castle_forged and light, and leaves "engraved"
 * @param {string} tags
 * @param {string[]} known The properties to look for
 * @returns {{properties: string[], tags: string}} What we found, and the text that remains
 */
export function extractProperties(tags, known) {
    let properties = new Set();
    let rest = [];
    for (let tag of tags.split(/[,;]/).map(t => t.trim()).filter(t => t)) {
        let key = tag.toLowerCase().replace(/\([+-]?\d+\)/g, "").trim().replace(/[\s-]+/g, "_");
        if (known.includes(key)) {
            properties.add(key);
        } else {
            rest.push(tag);
        }
    }
    return { properties: [...properties], tags: rest.join(", ") };
}

/**
 * Can this weapon be used for a light (hasty), standard or heavy (focused) strike?
 * @param {string[]} properties
 * @param {("hasty" | "standard" | "focused")} mode
 */
export function canStrike(properties, mode) {
    if (mode == "hasty") return !properties.includes("heavy");
    if (mode == "focused") return !properties.includes("light");
    return true;
}

/**
 * The modifier a weapon gives to an attack
 * @param {string[]} properties
 * @param {("hasty" | "standard" | "focused")} mode
 * @param {boolean} at_reach Whether the target is at the end of the weapon's reach, and not adjacent
 * @returns {number}
 */
export function weaponModifier(properties, mode, at_reach) {
    let has = (key) => properties.includes(key);
    let total = 1; // Weapons are helpful, unless something says otherwise
    if (has("reach")) total = at_reach ? 2 : 0;
    if ((has("heavy") && mode == "focused") || (has("light") && mode == "hasty")) total = 2;
    if (has("improvised")) total -= 1;
    if (has("two_handed")) total += 1;
    if (has("castle_forged")) total += 1;
    return total;
}

const PLAIN_AMMUNITION = /^(arrow|bolt)s?$/i;

/**
 * Ammunition that is counted. Quivers are endless, until they run low
 * @param {Item[]} items
 * @returns {{all: Item[], plain: Item | null}} Everything, including special arrows, and the ordinary kind
 */
export function countedAmmunition(items) {
    let all = items.filter(i => i.type == "gear" && /\b(arrow|bolt)s?\b/i.test(i.name));
    return { all, plain: all.find(i => PLAIN_AMMUNITION.test(i.name)) ?? null };
}

/**
 * The penalty that worn armor gives to checks requiring dexterity
 * @param {string[]} properties
 * @returns {number}
 */
export function dexterityModifier(properties) {
    return -["ill_fitting", "heavy"].filter(key => properties.includes(key)).length;
}

// 1 if large, -1 if small, 0 otherwise
function sizeOf(actor) {
    let traits = Object.values(actor?.system.traits ?? {}).map(t => t.text);
    if (traits.some(t => /\b(large|huge|giant|gargantuan|massive|enormous|colossal)\b/i.test(t))) return 1;
    if (traits.some(t => /\b(small|tiny)\b/i.test(t))) return -1;
    return 0;
}

/**
 * Best guess at whether an attacker is larger than their target, by trait or else by the size of their tokens
 * @param {Actor} attacker
 * @param {TokenDocument | null} attacker_token
 * @param {TokenDocument | null} target_token
 * @returns {boolean}
 */
export function guessLarger(attacker, attacker_token, target_token) {
    if (!target_token) return false;
    let difference = sizeOf(attacker) - sizeOf(target_token.actor);
    if (difference == 0 && attacker_token) {
        difference = attacker_token.width * attacker_token.height - target_token.width * target_token.height;
    }
    return difference > 0;
}

/**
 * Whether there is no gap between two tokens
 * @param {TokenDocument} a
 * @param {TokenDocument} b
 * @returns {boolean}
 */
export function areAdjacent(a, b) {
    let size = a.parent.grid.size;
    let gap = (axis, length) => Math.max(a[axis] - (b[axis] + b[length] * size), b[axis] - (a[axis] + a[length] * size));
    return Math.max(gap("x", "width"), gap("y", "height")) < size / 2;
}

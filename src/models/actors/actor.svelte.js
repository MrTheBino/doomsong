import { DoomsongDataModel } from "../base.svelte";

const fields = foundry.data.fields;

const MoveField = () => new fields.SchemaField({
    name: new fields.StringField({ initial: "New Move" }),
    text: new fields.StringField({ initial: "Do something" }),
    // TODO: more attributes, such as check type, bonuses, etc
});

const MovesList = () => new fields.TypedObjectField(MoveField(), { nullable: false });

export class ActorModel extends DoomsongDataModel {
    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            // Basic combat stats
            // Protection comes from worn armor, unless manual_protection is set. Read total_protection to get the right one
            protection: new fields.NumberField({ integer: true, min: 0, initial: 0 }),
            manual_protection: new fields.BooleanField({ initial: false }),
            toughness: new fields.SchemaField({
                // min: NumberField({ integer: true, min: 0, initial: 0 }), 
                max: new fields.NumberField({ integer: true, min: 0, initial: 0 }),
                value: new fields.NumberField({ integer: true, min: 0, initial: 0 }),
            }),
            footing: new fields.SchemaField({
                // min: NumberField({ integer: true, min: 0, initial: 0 }), 
                max: new fields.NumberField({ integer: true, min: 0, initial: 0 }),
                value: new fields.NumberField({ integer: true, min: 0, initial: 0 }),
            }),

            // Combat moves
            base_action_dice: new fields.NumberField({ integer: true, min: 1, initial: 1 }), // How many ya got, initially?
            // Each sub-array is the moves possible at that act, a simple object we'll expand later for more convenient automation
            moves: new fields.SchemaField({
                1: MovesList(),
                2: MovesList(),
                3: MovesList(),
                4: MovesList(),
                5: MovesList(),
                6: MovesList(),
            }),

            // Traits. Precede with + or ++ to make defined/super defined
            traits: new fields.TypedObjectField(
                new fields.SchemaField({
                    text: new fields.StringField({ initial: "New Trait" }),
                    level: new fields.NumberField({ integer: true, initial: 0, min: 0, max: 2 }),
                    notes: new fields.StringField({ initial: "" })
                }, { nullable: false }),
                { nullable: false }
            ),

            // Notes. Handy to have, might not keep forever
            notes: new fields.HTMLField({ initial: "Put notes here" })
        };
    }

    // These are getters rather than $derived, as they are also read outside of components, after items changed

    // The items of this actor, reactive if possible
    get _items() {
        return Array.from((this.parent.items.svelte ?? this.parent.items).values());
    }

    /** All armor being worn, best first. Does not include shields
     * @returns {Item[]}
     */
    get worn_armor() {
        return this._items
            .filter(i => i.type == "armor" && i.system.ready && !i.system.is_shield)
            .sort((a, b) => b.system.total_protection - a.system.total_protection);
    }

    /** The shield at hand, if any
     * @returns {Item | null}
     */
    get shield() {
        return this._items.find(i => i.type == "armor" && i.system.ready && i.system.is_shield) ?? null;
    }

    /** Protection against attacks. Only the best armor counts
     * @returns {number}
     */
    get total_protection() {
        if (this.manual_protection) return this.protection;
        return this.worn_armor[0]?.system.total_protection ?? 0;
    }

    /**
     * How difficult we are to attack, before spending any footing
     * @param {string | null} attack_type The result table used, as some armor resists some of them
     * @returns {number}
     */
    attackDifficulty(attack_type = null, ignore_protection = false) {
        let total = this.toughness.value;
        if (!ignore_protection) total += this.total_protection;
        if (!ignore_protection && attack_type == "attack_s" && this.worn_armor[0]?.system.properties.has("slash_resistant")) total += 1;
        return Math.max(total, this.min_difficulty || 0);
    }

    get attack_difficulty() {
        return this.attackDifficulty();
    }

    abilities = $derived(this.parent.items.filter(i => i.type == "ability"));

    // Migrations :/
    static migrateData(sourceData) {
        // Fix traits to be schema instead of + prefixed data
        for (let [tk, text] of Object.entries(sourceData.traits ?? {})) {
            if (typeof text == "string") {
                let level = [...text].filter(c => c == "+").length;
                text = text.replaceAll("+", "");
                sourceData.traits[tk] = {
                    level,
                    text
                }
            }
        }
        // Whoever sets protection directly wants it to be used. This includes everyone from before we looked at armor
        if (sourceData.protection > 0 && !("manual_protection" in sourceData)) {
            sourceData.manual_protection = true;
        }
        return sourceData;
    }
}

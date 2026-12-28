import { ItemModel } from "./item.svelte";

const fields = foundry.data.fields;

// How many of a consumable fit in the space of one
const STACK_SIZE = 6;

export class GearModel extends ItemModel {
    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            ...super.defineSchema(),
            // Basic item info
            bulk: new fields.NumberField({ integer: true, min: 0, initial: 1 }), // How much space does this take up
            quantity: new fields.NumberField({ integer: true, nullable: false, min: 0, initial: 1 }), // How many there are of a consumable. Up to 6 share the space

            // If true, consider this gear "ready"
            ready: new fields.BooleanField({ initial: true }),

            // Guilds have an endless supply of some items. Taking one leaves the original
            steady_supply: new fields.BooleanField({ initial: false })
        };
    }

    /** The space this takes up in total
     * @returns {number}
     */
    get slots() {
        return (this.bulk ?? 0) * Math.ceil(this.quantity / STACK_SIZE);
    }
}

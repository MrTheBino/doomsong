import { ARMOR_PROPERTIES } from "../../utils/gear_rules";
import { PropertiedGearModel } from "./properties";

const fields = foundry.data.fields;

export class ArmorModel extends PropertiedGearModel {
    static PROPERTIES = ARMOR_PROPERTIES;

    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            ...super.defineSchema(),
            // Before properties. The standard is 2
            protection: new fields.NumberField({ initial: 2, integer: true, min: 0 }),
            // Shields give no protection of their own, but help with blocking
            is_shield: new fields.BooleanField({ initial: false })
        };
    }

    /** The protection this gives while worn, including properties. Does not include resistances
     * @returns {number}
     */
    get total_protection() {
        if (this.is_shield) return 0;
        let total = this.protection ?? 0;
        if (this.properties.has("castle_forged")) total += 1;
        if (this.properties.has("heavy")) total += 1;
        if (this.properties.has("light")) total -= 1;
        return Math.max(0, total);
    }
}

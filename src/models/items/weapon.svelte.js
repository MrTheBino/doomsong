import { RollerApp } from "../../apps/roll_app.svelte";
import { WEAPON_PROPERTIES } from "../../utils/gear_rules";
import { PropertiedGearModel } from "./properties";

/** @import {WeaponSummary} from "../../utils/gear_rules" */

const fields = foundry.data.fields;

export class WeaponModel extends PropertiedGearModel {
    static PROPERTIES = WEAPON_PROPERTIES;

    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            ...super.defineSchema(),
            attack_type: new fields.StringField({
                initial: "attack_i",
                validateType: (v) => ["attack_b", "attack_i", "attack_p", "attack_s"].includes(v)
            })
        };
    }

    /** @returns {WeaponSummary} */
    get summary() {
        return {
            id: this.parent.id,
            name: this.parent.name,
            properties: [...this.properties]
        };
    }

    // Begin an attack flow with this weapon
    beginAttack() {
        if (!this.parent.actor) return ui.notifications.error("Not currently supported to attack with an unowned weapon");
        RollerApp.prompt(this.parent.actor, {
            roll: {
                roll_type: this.attack_type,
                weapon: this.summary
            }
        });
    }
}

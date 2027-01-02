import { ControlledLengthArrayField, DoomsongDataModel } from "./base.svelte";

export const fields = foundry.data.fields;

export class CombatModel extends DoomsongDataModel {
    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            // Currently set out action dice
            phase: new fields.StringField({
                initial: "begin",
                choices: ["begin", "set", "acts", "end", "retreat"]
            }),
            act: new fields.NumberField({ integer: true, min: 1, initial: 1, max: 6}),
            // Counted ourselves, as we do not use the turns and rounds of foundry
            round: new fields.NumberField({ integer: true, min: 1, initial: 1 })
        };
    }
}

export class CombatantModel extends DoomsongDataModel {
    // Some schema elements are consistent across all actor types. Define them here
    static defineSchema() {
        return {
            // Currently set out action dice
            set_dice: new fields.ArrayField(new fields.NumberField({
                integer: true,
                min: 1,
                initial: 1,
                max: 6
            })),

            // Which of the set dice were spent already, also by act
            spent_dice: new fields.ArrayField(new fields.NumberField({
                integer: true,
                min: 1,
                initial: 1,
                max: 6
            })),

            // A readied die, put aside to be used later: the act it was set to, and the name of the move that readied it.
            // There can only be one. It may be kept between rounds, in which case there is one die less to set (held_over)
            ready_act: new fields.NumberField({ integer: true, min: 1, max: 6, nullable: true, initial: null }),
            ready_move: new fields.StringField({ initial: "" }),
            held_over: new fields.BooleanField({ initial: false }),

            // Current owned action dice. Can be lost or gained via resisting [death], initially just 2 for
            available_dice: new fields.NumberField({ integer: true, min: 1, initial: 2 }),

            // Ids of the weapons used to attack this round. Each can only be used once
            used_weapons: new fields.ArrayField(new fields.StringField()),
        };
    }

    async _preCreate(data, options, user) {
        await super._preCreate(data, options, user);
        this.updateSource({
            available_dice: this.parent.actor?.system.base_action_dice ?? 1
        });
    }
}
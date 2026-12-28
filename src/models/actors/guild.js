import { DoomsongDataModel } from "../base.svelte";

const fields = foundry.data.fields;

export const ROSTER_STATUSES = ["active", "retired", "deceased"];

// The recruits that every new guild starts with, as localization keys at DS.guild.ranks
const FOUNDERS = ["guildmaster", "quartermaster", "record_keeper", "officer", "officer", "officer"];

// Don't extend ActorModel since we don't really intend for these to be fought
export class GuildModel extends DoomsongDataModel {
    static defineSchema() {
        return {
            purpose: new fields.StringField({ initial: "" }),
            hierarchy: new fields.StringField({ initial: "" }),

            // Maps, optionally of an actual scene
            maps: new fields.TypedObjectField(
                new fields.SchemaField({
                    title: new fields.StringField({ initial: "" }),
                    img: new fields.FilePathField({ categories: ["IMAGE"] }),
                    scene: new fields.DocumentUUIDField({ type: "Scene" })
                }, { nullable: false }),
                { nullable: false }
            ),

            // Members can be proper actors, or just a line of text
            roster: new fields.TypedObjectField(
                new fields.SchemaField({
                    name: new fields.StringField({ initial: "" }), // Name and traits are taken from the actor, if there is one
                    rank: new fields.StringField({ initial: "" }),
                    traits: new fields.StringField({ initial: "" }),
                    status: new fields.StringField({ initial: "active", choices: ROSTER_STATUSES }),
                    signed: new fields.BooleanField({ initial: false }), // Whether they signed the contract
                    actor: new fields.DocumentUUIDField({ type: "Actor" })
                }, { nullable: false }),
                { nullable: false }
            ),

            contract: new fields.HTMLField({ initial: "" }),
            notes: new fields.HTMLField({ initial: "" })
        };
    }

    /**
     * Add somebody to the roster
     * @param {object} member See the schema
     */
    addMember(member = {}) {
        return this.parent.update({ [`system.roster.${foundry.utils.randomID()}`]: member });
    }

    /**
     * Add an actor to the roster, unless they are already on it
     * @param {Actor} actor
     */
    async addActor(actor) {
        if (Object.values(this.roster).some(m => m.actor == actor.uuid)) {
            ui.notifications.info("DS.guild.already_member", { format: { name: actor.name } });
            return;
        }
        return this.addMember({ name: actor.name, actor: actor.uuid });
    }

    // Add blank entries for the first recruits of a new guild
    addFounders() {
        return this.parent.update({
            "system.roster": Object.fromEntries(FOUNDERS.map(rank => [
                foundry.utils.randomID(),
                { rank: game.i18n.localize(`DS.guild.ranks.${rank}`) }
            ]))
        });
    }

    /**
     * Add a map
     * @param {Scene | null} scene
     */
    addMap(scene = null) {
        return this.parent.update({
            [`system.maps.${foundry.utils.randomID()}`]: scene ? {
                title: scene.navName || scene.name,
                img: scene.thumb || scene.background?.src || null,
                scene: scene.uuid
            } : { title: game.i18n.localize("DS.guild.new_map") }
        });
    }
}

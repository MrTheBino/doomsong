import { extractProperties } from "../../utils/gear_rules";
import { GearModel } from "./gear.svelte";

const fields = foundry.data.fields;

/**
 * Gear with a fixed set of properties, and free text tags for anything the rules do not know about
 */
export class PropertiedGearModel extends GearModel {
    /** Known properties. To be overridden
     * @type {string[]}
     */
    static PROPERTIES = [];

    static defineSchema() {
        return {
            ...super.defineSchema(),
            properties: new fields.SetField(new fields.StringField({ choices: this.PROPERTIES })),
            tags: new fields.StringField({ initial: "" })
        };
    }

    static migrateData(source, ...args) {
        // Properties used to be written into the tags. Only look at complete items ("bulk"), not at updates
        if (source.tags && "bulk" in source && !("properties" in source)) {
            Object.assign(source, extractProperties(source.tags, this.PROPERTIES));
        }
        return super.migrateData(source, ...args);
    }

    // Tags and properties must always be saved together, as migrateData would otherwise get only one half of the story
    async _preUpdate(changes, options, user) {
        let system = changes.system;
        if (system && ("tags" in system || "properties" in system)) {
            system.tags ??= this.tags;
            system.properties ??= [...this.properties];
        }
        return super._preUpdate(changes, options, user);
    }
}

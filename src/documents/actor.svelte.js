/** @import {Consequence} from "../utils/roll.svelte" */
/** @import {ConsequenceContext} from "../utils/consequence_choices" */

import { GenericComponentApp } from "../apps/generic_app";
import { RollerApp } from "../apps/roll_app.svelte";
import { DOOMSONG } from "../consts";
import { loc } from "../utils/loc";
import { partySize } from "../utils/ownership";
import { sufferDamage } from "../utils/roll.svelte";
import { countedAmmunition } from "../utils/gear_rules";
import { moveGear } from "../utils/theft";
import EditTraitApp from "../components/apps/EditTraitApp.svelte";

/**
 * Our custom class for Icon Actors
 */
export class DoomsongActor extends Actor {
    /* @override
     * This is the best place to overwrite "top level" properties like name 
     * and prototype token attributes. Otherwise, use models
     */
    async _preCreate(...[data, options, user]) {
        await super._preCreate(data, options, user);

        let mods = {}

        // Set token defaults
        if (data.prototypeToken?.displayBars) {
            mods["prototypeToken.displayBars"] = 50;
        }
        if (data.prototypeToken?.displayName) {
            mods["prototypeToken.displayName"] = 50;
        }
        if (data.prototypeToken?.bar1?.attribute) {
            mods["prototypeToken.bar1.attribute"] = "toughness";
        }
        if (data.prototypeToken?.bar2?.attribute) {
            mods["prototypeToken.bar2.attribute"] = "toughness";
        }

        // Set actorlink defaults
        if (data.prototypeToken?.actorLink == undefined) {
            let link = data.type !== "npc";
            mods["prototypeToken.actorLink"] = link;
        }

        // Set disposition defaults
        if (data.prototypeToken?.disposition == undefined) {
            mods["prototypeToken.disposition"] = {
                "player": CONST.TOKEN_DISPOSITIONS.FRIENDLY,
                "npc": CONST.TOKEN_DISPOSITIONS.HOSTILE,
            }[data.type] || CONST.TOKEN_DISPOSITIONS.NEUTRAL;
        }

        // Save only if necessary
        if (Object.keys(mods).length > 0) {
            this.updateSource(mods);
        }
    }

    // Apply the dead status effect
    async markDead() {
        if (!this.statuses.has("dead")) {
            await this.createEmbeddedDocuments("ActiveEffect", [{
                name: "Dead",
                img: "icons/svg/skull.svg",
                statuses: ["dead"],
                flags: {
                    core: {
                        overlay: true // Makes it big
                    }
                }
            }]);
        }
    }

    async _preUpdate(changed, options, user) {
        let allowed = await super._preUpdate(changed, options, user);
        if (allowed === false) return false;
        let toughness = foundry.utils.getProperty(changed, "system.toughness.value");
        if (toughness > this.system.toughness?.value) options.toughness_regained = true;
    }

    // Regaining toughness saves those who would otherwise die in a few rounds
    _onUpdate(changed, options, userId) {
        super._onUpdate(changed, options, userId);
        if (!options.toughness_regained || game.user.id != userId) return;
        let ids = this.effects.filter(e => e.flags[game.system.id]?.rounds?.fatal && !e.flags[game.system.id].rounds.incurable).map(e => e.id);
        if (ids.length) this.deleteEmbeddedDocuments("ActiveEffect", ids);
    }

    // All we do here is show changes in stats
    prepareDerivedData() {
        super.prepareDerivedData();
        this._showDeltaStats();
    }


    // Guilds have neither of these
    _oldToughness = this.system.toughness?.value;
    _oldFooting = this.system.footing?.value;
    /**
     * Show a scrolling stat change for footing/toughness, if they change
     */
    _showDeltaStats() {
        if (this.type == "guild") return;
        let tough_delta = this.system.toughness.value - this._oldToughness;
        if (tough_delta) {
            this._oldToughness = this.system.toughness.value;
            this._displayScrollingDelta("Toughness", tough_delta);
        }
        let footing_delta = this.system.footing.value - this._oldFooting;
        if (footing_delta) {
            this._oldFooting = this.system.footing.value;
            this._displayScrollingDelta("Footing", footing_delta);
        }
    }

    /**
       * Display changes to active effects as scrolling Token status text.
       * @param {boolean} enabled     Is the active effect currently enabled?
       * @protected
       */
    _displayScrollingDelta(attribute, delta) {
        const tokens = this.getActiveTokens(true);
        const text = `${delta > 0 ? "+" : ""}${delta} ${attribute}`;
        for (const token of tokens) {
            if (!token.visible || token.document.isSecret) continue;
            canvas.interface.createScrollingText(token.center, text, {
                anchor: CONST.TEXT_ANCHOR_POINTS.CENTER,
                direction: delta > 0 ? CONST.TEXT_ANCHOR_POINTS.TOP : CONST.TEXT_ANCHOR_POINTS.BOTTOM,
                distance: (2 * token.h),
                fontSize: 28,
                stroke: 0x000000,
                strokeThickness: 4,
                jitter: 0.25 // TODO experiment with this
            });
        }
    }

    // This actor's place in the current combat, if they have one
    get currentCombatant() {
        return game.combat?.combatants.find(c => c.actor == this) ?? null;
    }

    // All injuries, whether they are on the mend or not
    get injuries() {
        return this.effects.filter(e => e.flags[game.system.id]?.type == "injury");
    }

    /**
     * How often something happened since dawn
     * @param {("death" | "hold_out" | "heal")} key
     * @returns {number}
     */
    getTally(key) {
        return this.getFlag(game.system.id, "since_dawn")?.[key] ?? 0;
    }

    /**
     * Count something until dawn
     * @param {("death" | "hold_out" | "heal")} key
     */
    tally(key) {
        return this.setFlag(game.system.id, "since_dawn", { [key]: this.getTally(key) + 1 });
    }

    // Forget everything we counted since the last dawn
    async newDawn() {
        await this.unsetFlag(game.system.id, "since_dawn");
        ui.notifications.info("DS.dawn.done", { format: { name: this.name } });
    }

    /**
     * Resolve a consequence of a roll on this actor
     * @param {Consequence} consequence 
     * @param {string | null} choice The chosen condition key, injury id or item id, for consequences that leave a choice
     * @param {ConsequenceContext} [context] What led to this
     * @returns {Promise<boolean | void>} False if the user changed their mind
     */
    async applyConsequence(consequence, choice = null, context = {}) {
        if (consequence.victim) {
            // Happens to someone else
            let { victim: _, ...rest } = consequence;
            let victim = choice && fromUuidSync(choice);
            if (!victim) return false;
            if (!rest.suffer) return victim.actor.applyConsequence(rest, null, context);
            await sufferDamage(victim, this._sufferedType(rest.suffer, context));
            return;
        }

        let handled = false;
        const { toughness, footing } = this.system;

        if (consequence.toughness_max) {
            handled = true;
            let max = Math.max(0, toughness.max + consequence.toughness_max);
            await this.update({
                "system.toughness.max": max,
                "system.toughness.value": Math.min(toughness.value, max)
            });
        }
        if (consequence.toughness) {
            handled = true;
            let delta = (typeof consequence.toughness == "string") ? (await new Roll(consequence.toughness).roll()).total : consequence.toughness;
            let new_toughness = toughness.value + delta;
            if (consequence.cap) new_toughness = Math.min(new_toughness, Math.max(toughness.value, toughness.max));
            if (consequence.min_toughness != null && toughness.value >= consequence.min_toughness && new_toughness < consequence.min_toughness) new_toughness = consequence.min_toughness;
            if (consequence.max_toughness != null && toughness.value <= consequence.max_toughness && new_toughness > consequence.max_toughness) new_toughness = consequence.max_toughness;
            await this.update({
                "system.toughness.value": Math.max(0, new_toughness)
            });
        }
        if (consequence.footing) {
            handled = true;
            let delta = (typeof consequence.footing == "string") ? (await new Roll(consequence.footing).roll()).total : consequence.footing;
            let new_footing = footing.value + delta;
            if (consequence.min_footing != null && footing.value >= consequence.min_footing && new_footing < consequence.min_footing) new_footing = consequence.min_footing;
            if (consequence.max_footing != null && footing.value <= consequence.max_footing && new_footing > consequence.max_footing) new_footing = consequence.max_footing;
            await this.update({
                "system.footing.value": Math.max(0, new_footing)
            });
        }
        if (consequence.resist_death) {
            handled = true;
            if (this.type == "npc" && this.system.base_action_dice == 1) {
                // Minor npcs do not resist death. Die instantly
                await this.markDead();
            } else {
                RollerApp.prompt(this, { roll: { roll_type: "death" } });
            }
        }
        if (consequence.check) {
            handled = true;
            RollerApp.prompt(this, { roll: { roll_type: consequence.check, difficulty: consequence.difficulty, on_fail: consequence.on_fail } });
        }
        if (consequence.dead) {
            handled = true;
            await this.markDead();
        }
        if (consequence.injury) {
            handled = true;
            await this.createEmbeddedDocuments("ActiveEffect", [{
                name: consequence.injury.name,
                img: consequence.injury.icon ?? "icons/svg/bones.svg",
                statuses: ["cursed"],
                flags: {
                    [game.system.id]: {
                        type: "injury"
                    }
                }
            }]);
        }
        if (consequence.suffer) {
            handled = true;
            await sufferDamage(this.token ?? this, this._sufferedType(consequence.suffer, context));
        }
        if (consequence.announce) {
            handled = true;
            await this._announce(consequence.announce);
        }
        if (consequence.ammo) {
            handled = true;
            await this._runLow(consequence.ammo);
        }
        if (consequence.steal && choice) {
            let item = this.items.get(choice);
            if (!item || !context.attacker) return false;
            await moveGear(item, context.attacker, "stolen");
            return true;
        }
        if (consequence.weapon_fate && choice) {
            let [fate, id] = choice.split(":");
            let item = this.items.get(id);
            if (!item) return false;
            return fate == "break" ? this._breakItem(item) : this._dropItem(item);
        }
        if (consequence.drop_held && choice) {
            let item = this.items.get(choice);
            return item ? this._dropItem(item) : false;
        }
        if ((consequence.worn_armor || consequence.blocked_with) && choice) {
            let item = this.items.get(choice);
            if (!item) return false;
            if (consequence.worn_armor == "ill_fitting") {
                await item.update({ "system.properties": [...item.system.properties, "ill_fitting"] });
            } else {
                let sure = await foundry.applications.api.DialogV2.confirm({
                    window: { title: "DS.consequence.destroy_title" },
                    content: `<p>${game.i18n.format("DS.consequence.destroy", { item: foundry.utils.escapeHTML(item.name), name: foundry.utils.escapeHTML(this.name) })}</p>`
                });
                if (!sure) return false;
                await item.delete();
            }
            return true;
        }
        if (consequence.condition) {
            handled = true;
            await this._gainCondition(consequence.condition.name, consequence.condition.icon, consequence.condition);
        }
        if (consequence.condition_choice && choice) {
            handled = true;
            await this._gainCondition(loc(`DS.conditions.${choice}`), DOOMSONG.condition_icons[choice]);
        }
        if (consequence.remove_condition) {
            handled = true;
            let ids = this.effects.filter(e => this._conditionName(e) == consequence.remove_condition).map(e => e.id);
            await this.deleteEmbeddedDocuments("ActiveEffect", ids);
        }
        if (consequence.mend && choice) {
            handled = true;
            await this._mendInjury(this.effects.get(choice), consequence.mend);
        }
        if (consequence.trait) {
            handled = true;
            await this.promptAddTrait({ text: consequence.trait });
        }
        if (consequence.gear) {
            handled = true;
            await this._gainGear(consequence.gear, {
                party: partySize(),
                half_party: Math.ceil(partySize() / 2)
            }[consequence.quantity] ?? 1);
        }
        if (consequence.tally) {
            handled = true;
            await this.tally(consequence.tally);
        }
        if (consequence.action_dice || consequence.discard_dice || consequence.exit_combat) {
            handled = true;
            let combatant = this.currentCombatant;
            if (!combatant) {
                ui.notifications.warn("DS.consequence.no_combat", { format: { name: this.name } });
            } else if (consequence.exit_combat) {
                await combatant.delete();
            } else if (consequence.discard_dice) {
                await combatant.discardDice();
            } else {
                await combatant.changeAvailableDice(consequence.action_dice);
            }
        }
        if (!handled) {
            ui.notifications.warn("DS.consequence.not_automated", { localize: true });
        }
    }

    // The table to suffer damage from. Not everything that causes damage has a damage type, in which case it hurts bluntly
    _sufferedType(type, context) {
        if (type != "same") return type;
        return context.type?.startsWith("attack") ? context.type : "attack_b";
    }

    // Post one of the texts at DS.consequence to chat
    _announce(key, data = {}) {
        let escaped = Object.fromEntries(Object.entries({ name: this.name, ...data }).map(([k, v]) => [k, foundry.utils.escapeHTML(String(v))]));
        return ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor: this, token: this.token }),
            content: game.i18n.format(`DS.consequence.${key}`, escaped)
        });
    }

    // It is still around, but has to be picked up and drawn again
    async _dropItem(item) {
        await item.update({ "system.ready": false });
        await this._announce("lost", { item: item.name });
    }

    async _breakItem(item) {
        let sure = await foundry.applications.api.DialogV2.confirm({
            window: { title: "DS.consequence.destroy_title" },
            content: `<p>${game.i18n.format("DS.consequence.destroy", { item: foundry.utils.escapeHTML(item.name), name: foundry.utils.escapeHTML(this.name) })}</p>`
        });
        if (!sure) return false;
        await item.delete();
        await this._announce("broken", { item: item.name });
    }

    // From now on, arrows have to be counted
    async _runLow(formula) {
        let roll = await new Roll(formula).roll();
        await roll.toMessage({
            speaker: ChatMessage.getSpeaker({ actor: this, token: this.token }),
            flavor: game.i18n.format("DS.consequence.arrows_left", { name: this.name })
        });
        let arrows = countedAmmunition(this.items.contents).plain;
        if (arrows) await arrows.update({ "system.quantity": roll.total });
        else await this._gainGear(loc("DS.consequence.arrows"), roll.total);
    }

    // Add gear, or more of it if we already have some
    async _gainGear(name, quantity) {
        let existing = this.items.find(i => i.type == "gear" && i.name == name);
        if (existing) {
            await existing.update({ "system.quantity": existing.system.quantity + quantity });
        } else {
            await this.createEmbeddedDocuments("Item", [{ type: "gear", name, system: { quantity } }]);
        }
    }

    /**
     * Set the protection by hand, or go back to that of the worn armor if given nothing
     * @param {string | number | null} value
     */
    setProtection(value) {
        let protection = Number.parseInt(value);
        let manual = Number.isInteger(protection);
        return this.update({
            "system.protection": manual ? Math.max(0, protection) : 0,
            "system.manual_protection": manual
        });
    }

    // The name of a condition, without how long it lasts
    _conditionName(effect) {
        let { rounds, lasts } = effect.flags[game.system.id] ?? {};
        return rounds?.name ?? lasts?.name ?? effect.name;
    }

    // How hard it is to struggle free of whatever holds us, if anyone said so
    get escapeDifficulty() {
        return this.effects.map(e => e.flags[game.system.id]?.escape).find(d => d) ?? null;
    }

    /**
     * Add a condition, unless we already have it
     * @param {string} name
     * @param {string} [icon]
     * @param {Consequence["condition"]} [details] How long it lasts, and what it does until then
     */
    async _gainCondition(name, icon, { rounds, fatal = false, incurable = false, lasts, drain, escape } = {}) {
        if (this.effects.some(e => this._conditionName(e) == name)) {
            ui.notifications.info("DS.consequence.has_condition", { format: { name: this.name, condition: name } });
            return;
        }
        let flags = { type: "condition" };
        let label = name;
        if (drain) flags.drain = drain;
        if (escape) flags.escape = escape;
        if (rounds || lasts) {
            let roll = await new Roll(rounds ?? lasts.formula).roll();
            if (roll.dice.length) await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this, token: this.token }), flavor: name });
            if (rounds) {
                flags.rounds = { name, left: roll.total, fatal, incurable };
                label = this._withRounds(name, roll.total);
            } else {
                flags.lasts = { name };
                label = `${name} (${game.i18n.format(`DS.consequence.label.${roll.total == 1 ? "last_" : ""}${lasts.unit}`, { value: roll.total })})`;
            }
        }
        await this.createEmbeddedDocuments("ActiveEffect", [{
            name: label,
            img: icon ?? "icons/svg/daze.svg",
            statuses: ["paralyzed"],
            flags: { [game.system.id]: flags }
        }]);
    }

    _withRounds(name, left) {
        return `${name} (${game.i18n.format(left == 1 ? "DS.consequence.last_round" : "DS.consequence.rounds_left", { count: left })})`;
    }

    // At the end of a round, effects that last for some rounds have one less to go
    async endRound() {
        for (let effect of [...this.effects]) {
            let drain = effect.flags[game.system.id]?.drain;
            if (drain) {
                await this.update({ "system.toughness.value": Math.max(0, this.system.toughness.value - drain) });
                await this._announce("drained", { value: drain, condition: this._conditionName(effect) });
            }
            let rounds = effect.flags[game.system.id]?.rounds;
            if (!rounds) continue;
            if (rounds.left > 1) {
                await effect.update({
                    name: this._withRounds(rounds.name, rounds.left - 1),
                    [`flags.${game.system.id}.rounds.left`]: rounds.left - 1
                });
                continue;
            }
            if (rounds.fatal) {
                let dies = await foundry.applications.api.DialogV2.confirm({
                    window: { title: "DS.consequence.fatal_title" },
                    content: `<p>${game.i18n.format("DS.consequence.fatal", { name: foundry.utils.escapeHTML(this.name) })}</p>`
                });
                if (dies) await this.markDead();
            } else {
                await this._announce("rounds_over", { condition: rounds.name });
            }
            await effect.delete();
        }
    }

    /**
     * Put an injury on the mend for 2D6 days, or heal it outright. Healed permanent injuries turn into traits
     * @param {ActiveEffect} injury
     * @param {("start" | "heal")} mode
     */
    async _mendInjury(injury, mode) {
        // While mending, the name includes the days left
        let name = injury.flags[game.system.id]?.mending?.name ?? injury.name;
        if (mode == "start") {
            if (injury.flags[game.system.id]?.mending) return;
            let roll = await new Roll("2d6").roll();
            await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this }), flavor: name });
            await injury.update({
                name: `${name} (${game.i18n.format("DS.consequence.mending", { days: roll.total })})`,
                [`flags.${game.system.id}.mending`]: { name, days: roll.total }
            });
        } else {
            let permanent = /\(perm(anent)?\)/i;
            if (permanent.test(name) || name.startsWith("Missing")) {
                await this.update({
                    [`system.traits.${foundry.utils.randomID()}`]: { text: name.replace(permanent, "").trim(), level: 0 }
                });
            }
            await injury.delete();
        }
    }


    // Add a new trait
    async promptAddTrait(initial = null) {
        let id = foundry.utils.randomID();
        let path = `system.traits.${id}`;
        await this.update({
            [path]: initial
        });
        let app = new GenericComponentApp(EditTraitApp, { doc: this, path }, { window: { title: "Add a trait" } });
        app.render({ force: true });
    }


    // Can be removed in v14, replaced with a flag
    get temporaryEffects() {
        const effects = [];
        for (const effect of this.allApplicableEffects()) {
            if (effect.active && effect.isTemporary) effects.push(effect);
            else if (effect.flags[game.system.id]?.show) effects.push(effect);
        }
        return effects;
    }
}
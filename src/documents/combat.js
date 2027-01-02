import { DOOMSONG } from "../consts";
import { loc } from "../utils/loc";


export class DoomsongCombat extends Combat {
    // Return the acts with any combatants
    get #actsWithCombatants() {
        let cba = this.combatantsByAct;
        return [1, 2, 3, 4, 5, 6].filter(act => cba[act].length != 0);
    }

    // Return the acts in which someone still has a die to spend
    get #actsToPlay() {
        let cba = this.combatantsByAct;
        return [1, 2, 3, 4, 5, 6].filter(act => cba[act].some(c => c.spent < c.actions));
    }

    // Advance this combat to the previous phase, or act within a phase
    async nextPhase(skipEmptyActs = true) {
        if (this.system.phase == "acts") {
            // Advance within acts, if there are remaining 
            let new_act;
            if (skipEmptyActs) {
                new_act = this.#actsToPlay.filter(act => act > this.system.act)[0] ?? 7;
            } else {
                new_act = this.system.act + 1;
            }

            // If new_act is now 7+, change phase to end of round instead. Leave act unchanged
            if (new_act > 6) {
                // Going back and forth does not end the round again
                let ended = this.getFlag(game.system.id, "round_ended");
                await this.update({
                    "system.phase": "end",
                    [`flags.${game.system.id}.round_ended`]: true
                });
                if (!ended) await this.#endRound();
                return this;
            } else {
                // Otherwise, use it
                return this.update({
                    "system.act": new_act
                });
            }
        } else {
            // Other phases are simpler to handle
            let next = {
                "begin": "set",
                "set": "acts",
                "end": "retreat",
                "retreat": "begin",
            }[this.system.phase] || "begin";
            let update = {
                "system.phase": next
            };

            // Reset act to 1 if we're entering acts (or the first empty)
            if (next == "acts") {
                // Before skipping any acts, we first randomize unset npc actions
                await this.randomizeNPCActions();

                if (skipEmptyActs) {
                    update["system.act"] = this.#actsToPlay[0] ?? 1;
                } else {
                    update["system.act"] = 1; // Just do the first
                }
            }

            // Reset all combatant dice if entering "begin"
            if (next == "begin") {
                await this.clearSetDice();
                update["system.round"] = this.system.round + 1;
                update[`flags.${game.system.id}.round_ended`] = false;
            }

            // Finally perform our update
            return this.update(update);
        }
    }

    // Unadvance this combat to the previous phase
    prevPhase(skipEmptyActs = true) {
        if (this.system.phase == "acts") {
            // Regress within acts, if there are remaining 
            let new_act;
            if (skipEmptyActs) {
                new_act = this.#actsWithCombatants.filter(act => act < this.system.act).at(-1) ?? 0;
            } else {
                new_act = this.system.act - 1;
            }

            // If new_act is now <= 0, change phase to set instead.
            if (new_act <= 0) {
                return this.update({
                    "system.phase": "set"
                });
            } else {
                // Otherwise, use the new act
                return this.update({
                    "system.act": new_act
                });
            }
        } else {
            // Other phases are simpler to handle
            let prev = {
                "set": "begin",
                "acts": "set",
                "end": "acts",
                "retreat": "end",
                "begin": "retreat",
            }[this.system.phase] || "begin";

            let update = { "system.phase": prev };
            if (prev == "retreat") update["system.round"] = Math.max(1, this.system.round - 1);
            // Reset act to 6 if we're entering acts (or the first empty)
            if (prev == "acts") {
                // Before skipping any acts, we first randomize unset npc actions
                if (skipEmptyActs) {
                    update["system.act"] = this.#actsWithCombatants.reverse()[0] ?? 1;
                } else {
                    update["system.act"] = 6; // Just do the first
                }
            }

            // Finally perform our update
            return this.update(update);
        }
    }

    // Count down whatever lasts for a number of rounds
    async #endRound() {
        let actors = new Set(this.combatants.map(c => c.actor).filter(a => a?.isOwner));
        for (let actor of actors) await actor.endRound?.();
    }

    // Clear all combatant actions, and allow them to use all of their weapons again
    async clearSetDice() {
        let updates = this.combatants.contents.map(c => ({
            _id: c._id,
            "system.set_dice": [],
            "system.spent_dice": [],
            "system.held_over": c.system.ready_act != null,
            "system.used_weapons": []
        }));
        await DoomsongCombatant.updateDocuments(updates, { parent: this });
    }

    // Randomize all non-player unset actions
    async randomizeNPCActions() {
        let updates = [];
        this.combatants.contents.forEach(c => {
            if (c.actor?.type == "npc" && !c.isDefeated && c.canSetDie()) {
                let new_set = [...c.system.set_dice, ...c.randomDice(c.round_dice - c.system.set_dice.length)];
                updates.push({
                    "_id": c._id,
                    "system.set_dice": new_set
                });
            }
        })
        await DoomsongCombatant.updateDocuments(updates, { parent: this });
    }

    // Modify this function to more or less simulate the normal triggerTurnEvents
    _manageTurnEvents() {

    }

    _onUpdate(changed, options, userId) {
        super._onUpdate(changed, options, userId);
        // always update turn markers
        this._updateTurnMarkers();

        // Clear movement histories 
        // this._clearMovementHistoryOnStartTurn(combatant, context)
        if (changed.system?.act) {
            let act = this.system.act;
            this.combatantsByAct[act].forEach(c => c.combatant.token?.clearMovementHistory());
        }
        // combatant.token.clearMovementHistory();

        let stateChanged = true;
        if (this.active) {
            // const play = c => c && (game.user.isGM ? !c.hasPlayerOwner : c.isOwner);
            // if ( play(this.combatant) ) this._playCombatSound("yourTurn");
            // else if ( play(this.nextCombatant) ) this._playCombatSound("nextUp");
        }
    }

    // Override this function to support multiple turn markers
    _updateTurnMarkers() {
        if (!canvas.ready) return;
        // Get the on deck tokens if this combat is active. Does not include those we are not allowed to know about
        let current_tokens = this.active ? this.combatants.filter(c => c.is_up).map(c => c.token?.object).filter(x => x) : [];

        // Clean up inactive
        for (const token of canvas.tokens.turnMarkers) {
            if (!current_tokens.includes(token)) token.renderFlags.set({ refreshTurnMarker: true });
        }

        // Set up active
        for (const token of current_tokens) {
            token?.renderFlags.set({ refreshTurnMarker: true });
        }
    }

    // Returns an Object<ActNumber, Array<[combatant, dice_this_act]>>
    /**
     * @returns {{[key: number]: Array<{
     *   combatant: Combatant,
     *   actions: number,
     *   spent: number
     * }>}
     */
    get combatantsByAct() {
        let result = {};
        for (let act = 1; act <= 6; act++) {
            let all_this_act = [];
            for (let c of this.combatants) {
                if (c.isDefeated) continue;
                let dice_this_act = c.system.set_dice.filter(x => x == act).length;
                if (dice_this_act > 0) {
                    all_this_act.push({
                        combatant: c,
                        actions: dice_this_act,
                        spent: c.spentIn(act)
                    });
                }
            }

            // Save no matter what, even if empty
            result[act] = all_this_act;
        }
        return result;
    }
}

export class DoomsongCombatant extends Combatant {
    // Guilds do not fight, their members do
    async _preCreate(data, options, user) {
        if (this.actor?.type == "guild") {
            ui.notifications.warn("DS.guild.no_combat", { localize: true });
            return false;
        }
        return super._preCreate(data, options, user);
    }

    ////////////////////////////////////////////////////////////
    // Combat utilities
    ////////////////////////////////////////////////////////////
    // Set a dice with a particular value
    setDice(...values) {
        let current = [...this.system.set_dice];
        // Add as many as we can
        for (let value of values) {
            if (current.length < this.round_dice) {
                current.push(value);
            }
        }
        return this.update({
            "system.set_dice": current.sort()
        });
    }

    // Can we currently set dice?
    canSetDie() {
        return this.system.set_dice.length < this.round_dice;
    }

    // How many dice we get to set this round. One less if we kept a readied die from the previous one
    get round_dice() {
        return Math.max(0, this.system.available_dice - (this.system.held_over ? 1 : 0));
    }

    // How many dice we set to, or already spent in, a given act
    actionsIn(act) {
        return this.system.set_dice.filter(d => d == act).length;
    }
    spentIn(act) {
        return this.system.spent_dice.filter(d => d == act).length;
    }

    // Whether we still have something to do in the current act, as far as this user may know
    get is_up() {
        let { phase, act } = this.combat?.system ?? {};
        if (phase != "acts" || this.isDefeated || !this.visible) return false;
        return this.visible_dice.includes(act) && this.spentIn(act) < this.actionsIn(act);
    }

    // Spend a die set to the given act. If a move readies it, it is put aside under the name of that move
    spendDie(act, ready_move = null) {
        if (this.spentIn(act) >= this.actionsIn(act)) return;
        let update = { "system.spent_dice": [...this.system.spent_dice, act].sort() };
        if (ready_move) {
            if (this.system.ready_act != null) {
                ui.notifications.warn("DS.combat.ready.only_one", { localize: true });
                return;
            }
            update["system.ready_act"] = act;
            update["system.ready_move"] = ready_move;
        }
        return this.update(update);
    }

    // Take back a die spent by mistake, including one that was readied this round
    unspendDie(act) {
        let index = this.system.spent_dice.indexOf(act);
        if (index == -1) return;
        let update = { "system.spent_dice": this.system.spent_dice.toSpliced(index, 1) };
        let { ready_act, held_over } = this.system;
        if (ready_act == act && !held_over && this.spentIn(act) == 1) {
            update["system.ready_act"] = null;
            update["system.ready_move"] = "";
        }
        return this.update(update);
    }

    // Use up a readied die, and tell everyone
    async spendReadyDie() {
        if (this.system.ready_act == null) return;
        let move = loc(this.system.ready_move);
        await this.update({ "system.ready_act": null, "system.ready_move": "" });
        let escape = foundry.utils.escapeHTML;
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor: this.actor, token: this.token }),
            content: game.i18n.format("DS.combat.ready.used", { name: escape(this.name), move: escape(move) })
        });
    }

    // Generate a random dice value
    randomDice(count = 1) {
        let dice = [];
        // Create an array of [action_count, act]. Need to know action_count to filter empty acts
        let act_move_counts;
        if (this.actor) {
            act_move_counts = Object.fromEntries([1, 2, 3, 4, 5, 6].map((act) => [act, Object.keys(this.actor.system.moves[act]).length]));
        } else {
            act_move_counts = Object.fromEntries([1, 2, 3, 4, 5, 6].map(x => [x, 0]));
        }
        while (dice.length < count) {
            let remaining_valid_acts = Object.entries(act_move_counts).filter(([_act, count]) => count > 0).map(([act, _count]) => act);
            if (remaining_valid_acts.length == 0) {
                // Just roll randomly - they'll get to move, at least!
                dice.push(Math.ceil(Math.random() * 6));
            } else {
                // Roll within valid
                let act = remaining_valid_acts[Math.floor(Math.random() * remaining_valid_acts.length)];
                act_move_counts[act]--; // Deduct
                dice.push(Number(act));
            }
        }
        return dice;
    }

    // Unset a die with the given number
    // Since is a sorted array, we don't care which
    unsetDie(value) {
        let found = this.system.set_dice.indexOf(value);
        if (found != -1) {
            let nv = [...this.system.set_dice];
            nv.splice(found, 1);
            // Not spent any more either, if it was the last one there
            let spent = [...this.system.spent_dice];
            if (this.spentIn(value) > nv.filter(d => d == value).length) spent.splice(spent.indexOf(value), 1);
            return this.update({
                "system.set_dice": nv,
                "system.spent_dice": spent
            });
        }
    }

    // Lose (negative) or gain (positive) action dice until the end of combat. We always keep between 1 and 2, or what the actor starts with
    changeAvailableDice(delta) {
        let max = Math.max(2, this.actor?.system.base_action_dice ?? 0); // Some creatures have 3
        let available_dice = Math.clamp(this.system.available_dice + delta, 1, max);
        return this.update({
            "system.available_dice": available_dice,
            "system.set_dice": this.#withoutExcess(available_dice - (this.system.held_over ? 1 : 0))
        });
    }

    // Our set dice, without those we can not have any more. Dice already spent are the last to go
    #withoutExcess(count) {
        let spent = [...this.system.spent_dice];
        let unspent = this.system.set_dice.filter(d => {
            let index = spent.indexOf(d);
            if (index != -1) spent.splice(index, 1);
            return index == -1;
        });
        return [...this.system.spent_dice, ...unspent].slice(0, Math.max(count, this.system.spent_dice.length)).sort();
    }

    // Discard all set dice. This is the same as spending them, just without any effect
    discardDice() {
        return this.update({
            "system.spent_dice": [...this.system.set_dice]
        });
    }

    _onUpdate(changed, options, userId) {
        super._onUpdate(changed, options, userId);
        // Whoever is done loses their marker
        if (changed.system) this.combat?._updateTurnMarkers();
    }

    // Remember that a weapon was used to attack this round
    markWeaponUsed(id) {
        if (this.system.used_weapons.includes(id)) return;
        return this.update({
            "system.used_weapons": [...this.system.used_weapons, id]
        });
    }

    // Easy check if we have any moves defined
    get hasMovesDefined() {
        if (!this.actor) return false;
        return [1, 2, 3, 4, 5, 6].some(act => Object.keys(this.actor.system.moves[act]).length != 0);
    }

    get thumbnail() {
        //if ( combatant._videoSrc && !combatant.img ) {
        //if ( combatant._thumb ) return combatant._thumb;
        //return combatant._thumb = await game.video.createThumbnail(combatant._videoSrc, {width: 100, height: 100});
        //}
        return this.img ?? CONST.DEFAULT_TOKEN;
    }

    // Ping this combatant's token
    ping() {
        if (!canvas.ready || (this.sceneId !== canvas.scene.id)) return;
        const token = this.token?.object;
        if (!token || !token.visible) {
            ui.notifications.warn("COMBAT.WarnNonVisibleToken", { localize: true });
            return;
        }
        return canvas.ping(token.center);
    }

    // TODO: remove these
    // Helper shorthand. Do we own this combatant?
    get owner() {
        return this.permission >= CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    }

    // Helper shorthand. Are we an owner or observer on this combatant. Todo: loft to document level, somehow?
    get observer() {
        return this.permission >= CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
    }

    // Helper shorthand. Is the token friendly?
    get friendly() {
        return (this.token?.disposition || 0) >= CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    }

    // For determining if an npc's set die is visible for the given act
    get visible_dice() {
        // Determine if acts visible at the current phase of combat
        if (this.observer || this.friendly) {
            return this.system.set_dice;
        } else {
            // Depends on mode and combat state
            let combat = this.combat;
            let mode = game.settings.get(game.system.id, DOOMSONG.settings.combat.view_acts.key);
            switch (combat.system.phase) {
                default:
                case "begin":
                    return [];
                case "set":
                    return mode == "before_plan" ? this.system.set_dice : [];
                case "acts":
                    return ["before_plan", "after_plan"].includes(mode) ? this.system.set_dice : (mode == "next_act" ? this.system.set_dice.filter(d => d <= combat.system.act) : []);
                case "retreat":
                case "end":
                    return this.system.set_dice;
            }
        }

    }

    // Whether we may know what this combatant is capable of in an act
    canSeeMoves(act) {
        if (!this.actor) return false;
        if (this.observer || this.friendly) return true;
        let mode = game.settings.get(game.system.id, DOOMSONG.settings.combat.view_moves.key);
        return mode == "all_for_act" && this.visible_dice.includes(act);
    }

    /** The moves we have in a given act
     * @returns {{id: string, name: string, text: string, readies: boolean}[]}
     */
    movesIn(act) {
        return Object.entries(this.actor?.system.moves?.[act] ?? {}).map(([id, move]) => describeMove(id, move));
    }
}

// Localize a move, and work out if it puts the die aside for later
export function describeMove(id, { name, text }) {
    return {
        id,
        name: loc(name),
        text: loc(text),
        readies: READY_MOVES.has(id) || /^ready (this|the|their|its) (action )?di(e|ce)/i.test(loc(text))
    };
}

// Default player moves that ready a die
const READY_MOVES = new Set(["aid", "setup", "withdraw"]);

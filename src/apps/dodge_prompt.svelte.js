import AttackFlowComponent from "../components/apps/attack/FlowComponent.svelte";
import { DOOMSONG } from "../consts";
import { SvelteApplicationMixin } from "../overrides/svelte_mixin.svelte";
import { onlineOwners } from "../utils/ownership";
import { sendSocket } from "../utils/socket.svelte";

/** @import {WeaponSummary} from "../utils/gear_rules" */
/** @import {DefenseRule} from "../utils/defense_text" */
/** @import {AttackEffect} from "../utils/effect_text" */

export class AttackFlowApp extends SvelteApplicationMixin(foundry.applications.api.ApplicationV2) {
    /** @type {AttackFlow} */
    flow = $state(null);

    constructor(flow, options = {}) {
        super(options);
        this.flow = flow;
    }

    static DEFAULT_OPTIONS = {
        classes: ["doomsong"],
        svelte: {
            component: AttackFlowComponent
        },
        position: {
            width: 500,
            height: "auto"
        }
    }

    // Cleanup
    async close(options) {
        delete IN_PROGRESS_APPS[this.flow.attack_id];
        return super.close(options);
    }

    /**
     * @param {AttackFlow} flow 
     */
    static async showFlow(flow) {
        let close = flow.step == FLOW_STEPS.COMPLETE;
        let in_progress = IN_PROGRESS_APPS[flow.attack_id];

        if (in_progress) {
            if (close) {
                in_progress.close();
            } else {
                in_progress.flow = flow;
            }
        } else {
            if (close) {
                // Do nothing
            } else {
                // Start and render a new one
                let attacker = fromUuidSync(flow.attack.attacker);
                let defender = fromUuidSync(flow.target);
                let prompt = new AttackFlowApp(flow, {
                    window: {
                        title: `${attacker.name} attacks ${defender.name}`
                    },
                });
                let others = Object.keys(IN_PROGRESS_APPS).length;
                IN_PROGRESS_APPS[flow.attack_id] = prompt;
                await prompt.render({ force: true });
                // An attack on several targets opens several windows. Don't stack them exactly
                if (others) {
                    let { left, top } = prompt.position;
                    prompt.setPosition({ left: left + others * 40, top: top + others * 40 });
                }
            }
        }
    }
}


// Maps attack id to a DodgePrompt, if there is one. Dodgeprompts
const IN_PROGRESS_APPS = {};

/**
 * What step in the flow are we?
 * @typedef {string} FlowStep
 */

/** 
 * @enum {FlowStep}
 */
export const FLOW_STEPS = {
    INITIATE: "UNUSED_FOR_NOW",
    DEFENSE: "DEFEND_YOURSELF",
    RESOLVE: "FLIP_THE_COIN_COWARD",
    COMPLETE: "IT_ALL_ENDS_SOMEDAY"
};

/** 
 * @typedef {object} AttackMetadata
 * @property {string} user id of the user initiating this attack
 * @property {string} attacker UUID of the actor(!) initiating this attack
 * @property {("attack_b" | "attack_p" | "attack_s" | "attack_i" | "impair")} [type] If provided, the result table to use. 
 * @property {string} [formula] Determines how dice are rolled (if at all) for this attack. If not provided, the attack hits automatically, 
 *                              and will not be prompted unless dodge_footing is specified.
 * @property {number} [difficulty_adjust] Circumstantial change to the difficulty, set by the attacker
 * @property {WeaponSummary} [weapon] What we attack with
 * @property {boolean} [larger] Whether the attacker is larger than the target
 * @property {boolean} [double_footing] If true, then footing spent to dodge this attack is doubled
 * @property {boolean} [ignore_protection] If true, the protection of the target does not count
 * @property {boolean} [no_dodge] If true, footing can only be spent to block with a shield
 * @property {boolean} [area] If true, this can be made against several targets at once
 * @property {boolean} [no_block] If true, shields are of no use
 * @property {string} [undefended_formula] Replaces the formula if the target spends no footing
 * @property {number} [dodge_cost] If provided, then spending this much footing allows you to completely ignore the attack. Usually for "guaranteed" attacks. Still prompts a defense
 * @property {boolean} [dodge_needs_shield] If true, dodge_cost is only an option with a shield
 * @property {AttackEffect[]} [effects] What else happens, depending on the result
 * @property {string} [effect] If provided, a flat amount of toughness loss or status to apply. Often paired with dodge_cost.
 */

/** A specific attack in progress. 
 * @typedef {object} AttackFlow
 * @property {string} attack_id Unique id of this attack flow
 * @property {string} target UUID of the target token document
 * @property {AttackMetadata} attack Attack metadata
 * @property {FlowStep} step What stage in the flow we are
 * @property {number} footing_spent Footing spent in defense. Effectively increases to-hit. Can also be used to satisfy "do"
 * @property {boolean} blocking Whether the defender uses their shield, if they have one and spend any footing
 * @property {DefenseRule[]} [defenses] Populated after defense submitted. Abilities of the defender that change the outcome
 * @property {number} bonus_dodge Augments footing spent, but does not cost footing
 * @property {number} final_target Populated after defense submitted. The difficulty of the check. Also housed in message
 * @property {string} [message_id] The id of the message corresponding to this flow's actual roll. Contains roll information and controls flipping
 * @property {Consequence[]} defender_consequences The remaining defender consequences that we can apply
 * @property {Consequence[]} attacker_consequences The remaining attacker consequences that we can apply.
 */
/** 
 * Symbol type for a token, can/should be replaced by proper fvtt types
 * @typedef {object} Token
 */


/**
 * Both broadcasts a flow and also updates it locally
 * @param {AttackFlow} flow 
 */
export function broadcastFlow(flow) {
    return Promise.all([
        sendSocket(DOOMSONG.socket.attack, flow),
        AttackFlowApp.showFlow(flow)
    ]);
}


/** 
 * Begin an attack on a single target. For several targets, call this once for each
 * @param {TokenDocument} target
 * @param {AttackMetadata} attack
 * @returns {AttackFlow | null} Null iff nobody can handle the attack
 */
export function initiateAttack(target, attack) {
    if (onlineOwners(target).length == 0) {
        ui.notifications.error(game.i18n.format("DS.attack.no_owner", { name: target.name }));
        return null;
    }
    /** @type {AttackFlow} */
    let flow = {
        attack_id: foundry.utils.randomID(),
        attack,
        target: target.uuid,
        footing_spent: 0,
        bonus_dodge: 0,
        blocking: true,
        step: FLOW_STEPS.DEFENSE
    };
    if (!attack.formula && !attack.dodge_cost && attack.effect) {
        // It still does something, but does not need a roll. Skip to the resolution step
        flow.step = FLOW_STEPS.RESOLVE;
    }
    broadcastFlow(flow);
    return flow;
}

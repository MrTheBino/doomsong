<script>
    import attack_img from "$assets/icons/attack.png";
    import Incrementer from "../../fields/Incrementer.svelte";
    import {
        broadcastFlow,
        FLOW_STEPS,
    } from "../../../apps/dodge_prompt.svelte";
    import { rollCheck } from "../../../utils/roll.svelte";
    import { stop } from "../../../utils/handlers";
    import Portrait from "../../fields/Portrait.svelte";
    import { loc } from "../../../utils/loc";
    import { defensesAgainst } from "../../../utils/defense_text";

    /** @import { AttackFlowApp } from "../../../apps/dodge_prompt.svelte" */

    /**
     * @type {{app: AttackFlowApp, attacker: Actor, defender: Actor}}
     */
    let { app, attacker, defender } = $props();

    // Damage can be blocked with a shield, and may get through patched up armor
    let is_attack = $derived(app.flow.attack.type?.startsWith("attack"));
    let armor = $derived(defender.system.worn_armor[0] ?? null);
    let shield = $derived(
        is_attack && !app.flow.attack.no_block ? defender.system.shield : null,
    );

    // How much footing can be spent. If the attack can't be dodged, this requires blocking
    let max_footing = $derived(
        app.flow.attack.no_dodge && !(shield && app.flow.blocking)
            ? 0
            : Math.max(0, defender.system.footing.value),
    );
    let footing_spent = $derived(
        Math.clamp(app.flow.footing_spent || 0, 0, max_footing),
    );

    // Some attacks can be avoided entirely, for a price
    let can_avoid = $derived(
        app.flow.attack.dodge_cost &&
            (!app.flow.attack.dodge_needs_shield || defender.system.shield),
    );

    // Abilities of the defender that help against this attack. Only the defender may look at them, and decide if they apply
    let defenses = $derived(defensesAgainst(defender, app.flow.attack));
    let overrides = $state({});
    let active_defenses = $derived(
        defenses.filter((d, i) => overrides[i] ?? d.active),
    );
    let double_footing = $derived(
        app.flow.attack.double_footing ||
            active_defenses.some((d) => d.id == "double_dodge"),
    );

    // What the defender should know about this attack
    let notes = $derived.by(() => {
        let { double_footing, ignore_protection, no_dodge, no_block, undefended_formula } = app.flow.attack;
        return [
            double_footing && "double_footing",
            ignore_protection && "ignore_protection",
            no_dodge && no_block && "no_defense",
            no_dodge && !no_block && "no_dodge",
            !no_dodge && no_block && "no_block",
            undefended_formula && "undefended_focused",
        ].filter((n) => n);
    });

    let total_difficulty = $derived.by(() => {
        let total = defender.system.attackDifficulty(
            app.flow.attack.type,
            app.flow.attack.ignore_protection,
        ); // Baseline from toughness and protection
        total +=
            (double_footing ? 2 : 1) * footing_spent; // Dodge footing. Double if double footing
        total += app.flow.attack.difficulty_adjust ?? 0; // Circumstances, as judged by the attacker
        if (shield && app.flow.blocking && footing_spent > 0) total += 1;
        total += app.flow.bonus_dodge; // Any other bonuses
        return total;
    });

    async function submit(e) {
        stop(e);
        let { formula, undefended_formula } = app.flow.attack;
        if (undefended_formula && footing_spent == 0) formula = undefended_formula;
        let new_footing = defender.system.footing.value - footing_spent;
        app.flow.footing_spent = footing_spent;
        app.flow.defenses = $state.snapshot(active_defenses);
        // Do the roll!
        let result = await rollCheck({
            roll_type: app.flow.attack.type,
            difficulty: total_difficulty,
            formula,
            author: app.flow.attack.user,
            speaker: ChatMessage.getSpeaker({ actor: attacker, token: attacker.token }),
            target: app.flow.target,
            in_flow: true,
            weapon: app.flow.attack.weapon,
            larger: app.flow.attack.larger,
            crest_bonus:
                is_attack && armor?.system.properties.has("piecemeal")
                    ? armor.system.total_protection
                    : 0,
        });

        // Deduct the footing!
        defender.update({
            "system.footing.value": new_footing,
        });

        // Broadcast the flow!
        app.flow.step = FLOW_STEPS.RESOLVE; // We move on to the resolution step
        app.flow.message_id = result.message._id;
        app.flow.final_target = total_difficulty;
        broadcastFlow(app.flow);
    }

    // Spend footing to have nothing to do with this at all
    async function avoid() {
        let cost = app.flow.attack.dodge_cost;
        await defender.update({
            "system.footing.value": defender.system.footing.value - cost,
        });
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor: defender, token: defender.token }),
            content: game.i18n.format("DS.attack.avoided", {
                defender: foundry.utils.escapeHTML(defender.name),
                attacker: foundry.utils.escapeHTML(attacker.name),
                cost,
            }),
        });
        app.flow.step = FLOW_STEPS.COMPLETE;
        broadcastFlow(app.flow);
    }
</script>

<form onsubmit={submit}>
    <div class="container">
        <div class="row">
            <div class="col-5">
                <h1 class="col clip-text">{attacker.name}</h1>
            </div>
            <div class="col-2">
                <h1>vs</h1>
            </div>
            <div class="col-5">
                <h1 class="col clip-text">{defender.name}</h1>
            </div>
        </div>
        <div class="row">
            <div class="col">
                <Portrait doc={attacker} />
            </div>
            <div class="col">
                <img src={attack_img} alt="An axe striking a shield" />
            </div>
            <div class="col">
                <Portrait doc={defender} />
            </div>
        </div>
        <div class="row">
            <div class="col">
                <p>{loc("DS.attack.footing_explain")}</p>
            </div>
        </div>

        {#if defender.isOwner}
            {#each defenses as defense, i}
                <label class="defense">
                    <input
                        type="checkbox"
                        name="defense_{defense.id}"
                        checked={overrides[i] ?? defense.active}
                        onchange={(e) => (overrides[i] = e.target.checked)}
                    />
                    <span><b>{defense.name}.</b> {defense.text}</span>
                </label>
            {/each}
        {/if}

        {#each notes as note}
            <p class="note">
                <i class="fas fa-warning"></i>
                {loc(`DS.attack.rules.${note}`)}
            </p>
        {/each}

        <div class="inputs">
            <label for="footing_spent">{loc("DS.attack.footing_spent")}:</label>
            <Incrementer
                name="footing_spent"
                min="0"
                max={max_footing}
                bind:value={app.flow.footing_spent}
                style={"margin-left: auto"}
                width="140px"
            />
        </div>

        {#if shield}
            <label class="blocking">
                <input
                    type="checkbox"
                    name="blocking"
                    bind:checked={app.flow.blocking}
                />
                {loc("DS.attack.blocking")} {shield.name} (+1)
            </label>
        {/if}

        <div class="inputs">
            <label
                for="bonus_dodge"
                data-tooltip={loc("DS.attack.bonus_dodge")}
            >
                Bonus Dodge:
            </label>
            <Incrementer
                name="bonus_dodge"
                bind:value={app.flow.bonus_dodge}
                style={"margin-left: auto"}
                width="140px"
            />
        </div>

        <p>{loc("DS.attack.total_difficulty")}: {total_difficulty}</p>

        {#if can_avoid}
            <button
                type="button"
                class="avoid"
                disabled={!defender.isOwner ||
                    defender.system.footing.value < app.flow.attack.dodge_cost}
                onclick={avoid}
            >
                {game.i18n.format("DS.attack.avoid", {
                    cost: app.flow.attack.dodge_cost,
                })}
            </button>
        {/if}

        <button
            class={{
                devote: true,
                elevated: true,
                disabled:
                    defender.permission < CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
            }}
        >
            Commit
        </button>
    </div>
</form>

<style lang="scss">
    p {
        text-align: center;
        font-size: large;
        font-weight: 300;
    }

    p.note {
        font-size: medium;
        font-weight: bold;
        margin: 0;
    }

    .avoid {
        width: 100%;
        margin-bottom: 5px;
    }

    .defense {
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 2px 0px;
    }

    .blocking {
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 5px 0px;
    }

    .inputs {
        width: 100%;
        height: 3em;
        display: flex;
        flex-direction: row;

        label {
            font-weight: 300;
        }
    }

    button.devote {
        min-height: 60px;
        font-size: xx-large;
        width: 100%;
    }
</style>

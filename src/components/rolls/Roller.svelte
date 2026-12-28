<script>
    import { targetedTokens } from "../../utils/target.svelte";
    import {
        currentAttackDifficulty,
        FALLBACK_RESULT_TABLE,
        formulaFor,
        resultTables,
        rollCheck,
    } from "../../utils/roll.svelte";
    import { readAbilityEffects } from "../../utils/effect_text";
    import { initiateAttack } from "../../apps/dodge_prompt.svelte";
    import Incrementer from "../fields/Incrementer.svelte";
    import { loc } from "../../utils/loc";
    import { guessAdjustments, requestTally } from "../../utils/adjustments";
    import {
        areAdjacent,
        canStrike,
        countedAmmunition,
        dexterityModifier,
        guessLarger,
        weaponModifier,
    } from "../../utils/gear_rules";

    /** @import {RollerApp} from "../../apps/roll_app.svelte" */
    /** @import {WeaponSummary} from "../../utils/gear_rules" */
    /** @import {AttackText} from "../../utils/attack_text" */

    /**
     * @type {({ app: RollerApp })}
     */
    let { app } = $props();

    // Gives tooltips for a given value
    function valueTooltip(value) {
        return loc(`DS.roll.value.${value}`);
    }

    // Our default choices
    function defaultChoices() {
        return foundry.utils.mergeObject(
            {
                traits: 0,
                gear: 0,
                conditions: 0,
                allies: 0,
                extras: 0,
            },
            app.options.roll?.preset_choices ?? {},
        );
    }

    // Our currently selected options
    let roll_type = $state(app.options.roll?.roll_type ?? "standard"); // Intended to be mutated
    let result_table = $derived(
        resultTables()[roll_type] ?? FALLBACK_RESULT_TABLE,
    );
    let choices = $state(defaultChoices());

    // Special rules of creature attacks. Those with a condition are up to the user
    /** @type {(AttackText | null)} */
    let attack_text = $derived(
        result_table.isOpposed ? (app.options.roll?.attack_text ?? null) : null,
    );
    let rules_active = $state(
        (app.options.roll?.attack_text?.rules ?? []).map((r) => !r.when),
    );
    let rules = $derived(attack_text?.rules ?? []);
    function activeRule(id) {
        return rules.find((r, i) => r.id == id && rules_active[i]) ?? null;
    }
    let ignore_protection = $derived(!!activeRule("ignore_protection"));
    // The type of roll the text asks for
    let suggested_mode = $derived.by(() => {
        if (!attack_text) return null;
        if (activeRule("focused")) return "focused";
        return activeRule("hasty") ? "hasty" : "standard";
    });

    // Everyone we are going to attack. Guilds and tokens without an actor can't defend themselves
    let targets = $derived(
        result_table.isOpposed
            ? targetedTokens()
                  .map((t) => t.document)
                  .filter((t) => t.actor?.system.toughness)
            : [],
    );
    // What else happens to them. Applied after the roll
    let effects = $derived([
        ...(attack_text?.effects ?? []).filter((e) => !e.impairs == is_attack),
        ...readAbilityEffects(app.actor).filter(
            (e) => is_attack || e.on.includes("success"),
        ),
    ]);
    let max_targets = $derived(attack_text?.max_targets ?? 1);

    // Who we are working on, for checks like [heal]
    let patient = $derived(
        result_table.hasPatient
            ? (targetedTokens().find((t) => t.actor?.system.toughness)?.actor ?? null)
            : null,
    );

    // Whoever opened the roller may have fixed the difficulty, in which case circumstances no longer matter
    let fixed_difficulty = $derived(
        roll_type == app.options.roll?.roll_type
            ? (app.options.roll.difficulty ?? null)
            : null,
    );
    let adjustments = $derived(
        fixed_difficulty === null ? result_table.adjustments : [],
    );
    // How often each adjustment applies
    let adjustment_counts = $derived(
        guessAdjustments(roll_type, adjustments, app.actor, patient),
    );
    let base_difficulty = $derived(
        fixed_difficulty ??
            (result_table.isOpposed
                ? currentAttackDifficulty(roll_type, ignore_protection)
                : ((roll_type == "struggle" ? app.actor.escapeDifficulty : null) ??
                  result_table.defaultDifficulty)),
    );
    let difficulty = $derived(
        adjustments.reduce(
            (total, { id, by }) => total + by * (adjustment_counts[id] || 0),
            base_difficulty,
        ),
    );

    function setAdjustment(id, count) {
        adjustment_counts = { ...adjustment_counts, [id]: count };
    }

    // Attacks deal damage, unlike [impair]
    let is_attack = $derived(roll_type.startsWith("attack"));
    /** @type {(WeaponSummary | null)} */
    let weapon = $derived(is_attack ? (app.options.roll?.weapon ?? null) : null);
    let attacker_token = $derived(
        app.actor.token ?? app.actor.getActiveTokens(false, true)[0] ?? null,
    );
    let target_token = $derived(targetedTokens()[0]?.document ?? null);

    // Circumstances of an attack. Best guesses, to be corrected by the user
    let at_reach = $derived(
        !attacker_token ||
            !target_token ||
            !areAdjacent(attacker_token, target_token),
    );
    let guessed_larger = $derived(
        is_attack && guessLarger(app.actor, attacker_token, target_token),
    );
    let larger = $derived(guessed_larger);

    // The user judges the first target. Unless they disagreed with our guess, we also guess for the others
    function largerThan(target) {
        if (larger != guessed_larger) return larger;
        return is_attack && guessLarger(app.actor, attacker_token, target);
    }
    let weapon_used = $derived(
        app.actor.currentCombatant?.system.used_weapons.includes(weapon?.id),
    );

    // What to shoot with. An empty id is a quiver, which never runs out unless it is running low
    let ammunition = $derived(
        weapon?.properties.includes("ranged")
            ? countedAmmunition(Array.from(app.actor.items.svelte.values()))
            : { all: [], plain: null },
    );
    let out_of_ammo = $derived(ammunition.plain?.system.quantity === 0);
    let ammo_id = $derived(
        ammunition.plain && !out_of_ammo && !/sling/i.test(weapon.name)
            ? ammunition.plain.id
            : "",
    );

    // Penalty from worn armor, if the check requires dexterity
    let dexterity_modifier = $derived(
        dexterityModifier([
            ...(app.actor.system.worn_armor?.[0]?.system.properties ?? []),
        ]),
    );
    let requires_dexterity = $state(false);

    // What the weapon adds, in addition to and without the limits of other gear
    function weaponBonus(mode) {
        return weapon ? weaponModifier(weapon.properties, mode, at_reach) : 0;
    }

    function signed(value) {
        return `${value >= 0 ? "+" : ""}${value}`;
    }

    // Button callback
    function setCategoryBonus(category, value) {
        choices[category] = value;
    }

    // Roll handler
    async function roll(mode) {
        let total_bonuses =
            choices.traits +
            choices.gear +
            choices.conditions +
            choices.allies +
            choices.extras +
            weaponBonus(mode) +
            (requires_dexterity ? dexterity_modifier : 0);
        if (weapon?.id) app.actor.currentCombatant?.markWeaponUsed(weapon.id);
        app._callback_on_close = false;
        let attack_count =
            Math.max(1, targets.length) * (activeRule("repeat")?.value ?? 1);
        let ammo = ammunition.all.find((i) => i.id == ammo_id);
        if (ammo) {
            ammo.update({
                "system.quantity": Math.max(
                    0,
                    ammo.system.quantity - attack_count,
                ),
            });
        }
        let heavy_damage = !!activeRule("heavy_damage");
        if (targets.length != 0) {
            let no_defense = !!activeRule("no_defense");
            let avoidable = activeRule("avoidable");
            let attack = {
                user: game.user.id,
                attacker: app.actor.uuid,
                type: roll_type,
                formula: formulaFor(mode, total_bonuses),
                difficulty_adjust:
                    difficulty -
                    currentAttackDifficulty(roll_type, ignore_protection),
                weapon,
                double_footing: !!activeRule("double_footing"),
                ignore_protection,
                area: max_targets > 1,
                effects: $state.snapshot(effects),
                no_dodge: no_defense || !!activeRule("no_dodge"),
                no_block: no_defense || !!activeRule("no_block"),
                undefended_formula: activeRule("undefended_focused")
                    ? formulaFor("focused", total_bonuses)
                    : null,
                dodge_cost: avoidable?.value ?? null,
                dodge_needs_shield: avoidable?.needs_shield ?? false,
            };
            let flow = null;
            for (let target of targets) {
                for (let i = 0; i < (activeRule("repeat")?.value ?? 1); i++) {
                    let started = initiateAttack(target, {
                        ...attack,
                        larger: heavy_damage || largerThan(target),
                    });
                    flow ??= started;
                }
            }
            if (app.callback) app.callback(flow);
        } else {
            let formula = formulaFor(mode, total_bonuses);
            rollCheck({
                roll_type,
                difficulty,
                formula,
                speaker: ChatMessage.getSpeaker({
                    actor: app.actor,
                    token: app.actor.token,
                }),
                target: patient?.uuid,
                // Only if it is still the check that was asked for
                on_fail:
                    roll_type == app.options.roll?.roll_type
                        ? (app.options.roll.on_fail ?? [])
                        : [],
                weapon,
                larger: larger || heavy_damage,
            }).then((result) => {
                if (app.callback) app.callback(result.message);
            });
            // Both get harder if repeated before dawn
            if (roll_type == "death") requestTally(app.actor, "death");
            if (roll_type == "heal" && patient) requestTally(patient, "heal");
        }
        app.close();
    }
</script>

<div class="doomsong container">
    <div class="header">
        <select class="elevated" bind:value={roll_type}>
            {#each Object.entries(resultTables()) as [key, table]}
                <option value={key}>{loc(table.label)}</option>
            {/each}
        </select>
        <span
            class="elevated difficulty"
            data-tooltip={loc(result_table.difficultyTooltip ?? "")}
        >{loc("DS.roll.difficulty")}:</span>
        <Incrementer
            type="number"
            name="difficulty"
            min="0"
            bind:value={difficulty}
            width="140px"
        />
    </div>
    {#if result_table.hasPatient || adjustments.length}
        <div class="adjustments">
            {#if result_table.hasPatient}
                <div class="patient">
                    {#if patient}
                        <b>{loc("DS.roll.patient")}:</b> {patient.name}
                    {:else}
                        {loc("DS.roll.no_patient")}
                    {/if}
                </div>
            {/if}
            {#each adjustments as { id, label, by, count } (id)}
                <label>
                    <input
                        type={count ? "number" : "checkbox"}
                        name={id}
                        min="0"
                        checked={!count && adjustment_counts[id] > 0}
                        value={adjustment_counts[id]}
                        onchange={(e) =>
                            setAdjustment(
                                id,
                                count
                                    ? Math.max(0, e.target.valueAsNumber || 0)
                                    : Number(e.target.checked),
                            )}
                    />
                    <span>{loc(label)} ({by > 0 ? "+" : ""}{by})</span>
                </label>
            {/each}
        </div>
    {/if}
    {#if is_attack || dexterity_modifier}
        <div class="adjustments circumstances">
            {#if weapon}
                <div>
                    <b>{weapon.name}</b>
                    {#each weapon.properties as property}
                        <span
                            class="property"
                            data-tooltip={loc(`DS.properties.weapon.${property}.tooltip`)}
                        >
                            {loc(`DS.properties.weapon.${property}.label`)}
                        </span>
                    {/each}
                </div>
                {#if weapon_used}
                    <div class="warning">
                        <i class="fas fa-warning"></i>
                        {loc("DS.attack.weapon_used")}
                    </div>
                {/if}
                {#if ammunition.all.length}
                    <label>
                        <span>{loc("DS.attack.ammunition")}:</span>
                        <select name="ammunition" bind:value={ammo_id}>
                            <option value="">{loc("DS.attack.endless")}</option>
                            {#each ammunition.all as item (item.id)}
                                <option value={item.id} disabled={item.system.quantity < 1}>
                                    {item.name} ({item.system.quantity})
                                </option>
                            {/each}
                        </select>
                    </label>
                    {#if out_of_ammo && !ammo_id}
                        <div class="warning">
                            <i class="fas fa-warning"></i>
                            {game.i18n.format("DS.attack.no_ammunition", { item: ammunition.plain.name })}
                        </div>
                    {/if}
                {/if}
                {#if weapon.properties.includes("reach")}
                    <label>
                        <input type="checkbox" name="at_reach" bind:checked={at_reach} />
                        <span>{loc("DS.attack.at_reach")}</span>
                    </label>
                {/if}
            {/if}
            {#if is_attack}
                <label data-tooltip={loc("DS.attack.larger_tooltip")}>
                    <input type="checkbox" name="larger" bind:checked={larger} />
                    <span>{loc("DS.attack.larger")}</span>
                </label>
            {/if}
            {#if dexterity_modifier}
                <label>
                    <input type="checkbox" name="requires_dexterity" bind:checked={requires_dexterity} />
                    <span>{loc("DS.roll.requires_dexterity")} ({dexterity_modifier})</span>
                </label>
            {/if}
        </div>
    {/if}
    {#if targets.length > 1 || rules.length || max_targets > 1}
        <div class="adjustments attack-rules">
            {#if targets.length > 1 || max_targets > 1}
                <div>
                    <b>{loc("DS.attack.targets")}:</b>
                    {targets.map((t) => t.name).join(", ") || "-"}
                    {#if max_targets > 1}
                        ({max_targets == Infinity
                            ? loc("DS.attack.any_targets")
                            : game.i18n.format("DS.attack.max_targets", { max: max_targets })})
                    {/if}
                </div>
            {/if}
            {#if targets.length > max_targets}
                <div class="warning">
                    <i class="fas fa-warning"></i>
                    {game.i18n.format("DS.attack.too_many_targets", {
                        count: targets.length,
                        max: max_targets,
                    })}
                </div>
            {/if}
            {#each rules as rule, i}
                <label>
                    <input type="checkbox" name="rule_{rule.id}" bind:checked={rules_active[i]} />
                    <span>
                        {game.i18n.format(`DS.attack.rules.${rule.id}`, { value: rule.value })}{#if rule.when}: <i>{rule.when}</i>{/if}
                    </span>
                </label>
            {/each}
        </div>
    {/if}
    <div class="roll-options">
        {#each ["traits", "gear", "conditions", "allies"] as category}
            <div>
                <span>{loc(`DS.roll.${category}`)}:</span>
            </div>
            {#each [-1, 0, 1, 2, 3] as value}
                {#if value <= 2 || category == "traits"}
                    <button
                        onclick={() => setCategoryBonus(category, value)}
                        data-tooltip={valueTooltip(value)}
                        class={{ active: choices[category] == value }}
                    >
                        {value > 0 ? "+" : ""}{value}
                    </button>
                {:else}
                    <!-- Pardon my ugly svelte -->
                    {#if category == "gear"}
                        <div class="extra top">
                            <button
                                aria-label="Increase extra bonus"
                                onclick={() =>
                                    setCategoryBonus(
                                        "extras",
                                        choices.extras + 1,
                                    )}
                            >
                                <i class="fas fa-caret-up"></i>
                            </button>
                        </div>
                    {:else if category == "conditions"}
                        <div class="extra mid" data-tooltip="Other bonuses">
                            <span>
                                {loc(`DS.roll.extras`)}:
                                {choices.extras > 0 ? "+" : ""}{choices.extras}
                            </span>
                        </div>
                    {:else if category == "allies"}
                        <div class="extra bottom">
                            <button
                                aria-label="Decrease extra bonus"
                                onclick={() =>
                                    setCategoryBonus(
                                        "extras",
                                        choices.extras - 1,
                                    )}
                            >
                                <i class="fas fa-caret-down"></i>
                            </button>
                        </div>
                    {/if}
                {/if}
            {/each}
        {/each}
    </div>
    <div class="roll-buttons">
        {#each [["hasty", is_attack ? "light" : "hasty"], ["standard", "standard"], ["focused", is_attack ? "heavy" : "focused"]] as [mode, label]}
            <button
                onclick={() => roll(mode)}
                class={{ suggested: mode == suggested_mode }}
                data-tooltip={mode == suggested_mode ? loc("DS.attack.suggested") : null}
                disabled={weapon && !canStrike(weapon.properties, mode)}
            >
                {loc(`DS.roll.type.${label}`)}
                {#if weapon}({signed(weaponBonus(mode))}){/if}
            </button>
        {/each}
    </div>
</div>

<style lang="scss">
    .container {
        background-color: white;
        border: solid black 1px;
        padding: 5px;
        margin-right: 10px;
        display: flex;
        flex-direction: column;
        z-index: calc(var(--z-index-ui) + 10);
        pointer-events: all;
        color: black;
        margin: -1rem;
    }

    .header {
        display: flex;
        flex-direction: row;
        align-items: center;
        border-bottom: 1px black solid;

        // Our difficulty selector
        select {
            flex-grow: 1;
            margin-right: 30px;
            font-size: larger;
        }
        .difficulty {
            padding-left: 5px;
            padding-right: 5px;
            font-weight: bolder;
            font-size: x-large;
        }
    }

    .adjustments {
        display: flex;
        flex-direction: column;
        border-bottom: 1px black solid;
        padding: 5px;

        label {
            display: flex;
            align-items: center;
            gap: 5px;
        }

        input[type="number"] {
            width: 3em;
            text-align: center;
        }
    }

    .property {
        border: 1px solid black;
        padding: 0px 3px;
        margin-left: 3px;
    }

    .roll-options {
        display: grid;
        grid-template: 1fr / 2fr repeat(4, 1fr) 2fr;
        align-items: center;
        justify-items: center;

        // Center text for modifiers
        div {
            width: 100%;
            height: 100%;
            display: flex;
            justify-content: end;
            align-items: center;

            span {
                font-weight: bold;
            }
        }

        // Our extra bonus modifier zone
        .extra {
            // margin: 1px;
            &.top,
            &.mid,
            &.bottom {
                border-left: 1px solid black;
            }
            &.mid {
                justify-content: center;
                font-size: large;
            }
        }

        // Buttons we want to be flush, like in the book
        button {
            cursor: pointer;
            font-size: large;
            box-shadow: none;
            width: 100%;

            outline: none;
            border-radius: 0px;
            border: none;
            padding: 0;
            background: none;
            color: black;

            &.active {
                color: white;
                background-color: black;
            }
        }
    }

    .roll-buttons {
        display: flex;
        flex-direction: row;

        button {
            flex-grow: 1;

            &.suggested {
                color: black;
                background: white;
                border: 3px double black;
                font-weight: bold;
            }

            &:disabled {
                opacity: 50%;
                cursor: not-allowed;
            }
        }
    }
</style>

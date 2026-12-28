<script>
    import { targetedTokens } from "../../utils/target.svelte";
    import {
        currentAttackDifficulty,
        FALLBACK_RESULT_TABLE,
        formulaFor,
        resultTables,
        rollCheck,
    } from "../../utils/roll.svelte";
    import { initiateAttack } from "../../apps/dodge_prompt.svelte";
    import Incrementer from "../fields/Incrementer.svelte";
    import { loc } from "../../utils/loc";
    import { guessAdjustments, requestTally } from "../../utils/adjustments";
    import {
        areAdjacent,
        canStrike,
        dexterityModifier,
        guessLarger,
        weaponModifier,
    } from "../../utils/gear_rules";

    /** @import {RollerApp} from "../../apps/roll_app.svelte" */
    /** @import {WeaponSummary} from "../../utils/gear_rules" */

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
                ? currentAttackDifficulty(roll_type)
                : result_table.defaultDifficulty),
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
    let larger = $derived(
        is_attack && guessLarger(app.actor, attacker_token, target_token),
    );
    let weapon_used = $derived(
        app.actor.currentCombatant?.system.used_weapons.includes(weapon?.id),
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
        // Guilds and tokens without an actor can't defend themselves
        let targets = targetedTokens()
            .map((t) => t.document)
            .filter((t) => t.actor?.system.toughness);
        if (result_table.isOpposed && targets.length != 0) {
            let flow = initiateAttack({
                targets,
                attack: {
                    user: game.user.id,
                    attacker: app.actor.uuid,
                    type: roll_type,
                    formula: formulaFor(mode, total_bonuses),
                    difficulty_adjust: difficulty - currentAttackDifficulty(roll_type),
                    weapon,
                    larger,
                },
            });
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
                weapon,
                larger,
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

            &:disabled {
                opacity: 50%;
                cursor: not-allowed;
            }
        }
    }
</style>

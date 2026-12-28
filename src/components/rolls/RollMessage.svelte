<script>
    import Die from "./Die.svelte";
    import RollingDie from "./RollingDie.svelte";
    import crest from "$assets/icons/crest.png";
    import skull from "$assets/icons/skull.png";
    import {
        broadcastSetDoom,
        getDoomedActor,
    } from "../doomcoin/doomcoin_tracker.svelte";
    import {
        FALLBACK_RESULT_TABLE,
        relevantConsequences,
        resultTables,
    } from "../../utils/roll.svelte";
    import { suspense, inSuspense } from "../../utils/suspense.svelte";
    import Consequence from "../combat/Consequence.svelte";
    import Coin from "./Coin.svelte";
    import SpinningCoin from "./SpinningCoin.svelte";
    import { loc } from "../../utils/loc";
    import { worsen } from "../../utils/effect_text";
    import { withLabels } from "../../utils/consequence_labels";
    import { applyDefenses, defensesAgainst } from "../../utils/defense_text";
    /** @import { RollMessageData, ResultEntry } from "../../utils/roll.svelte" */

    let { message } = $props();

    /** @type {RollMessageData} */
    let roll_data = $derived(message.doomsong);

    /** Reconstructed roll from the message
     * @type {Roll}
     */
    let roll = $derived(message.rolls[0]);

    /** The values on our d6's
     * @type {number[]}
     */
    let die_results = $derived(roll.dice[0].results);

    /** The sum total of + or - to the roll
     * @type {number}
     */
    let modifiers = $derived(roll.total - roll.dice[0].total); // Dumb hack, easier

    /** The result table to pull from */
    let result_table = $derived(
        resultTables()[roll_data.roll_type] ?? FALLBACK_RESULT_TABLE,
    );

    let [final_result_key, final_result] = $derived(
        result_table.resultForMessage(message, roll_data.coin_result),
    );

    /** What we get for a skull, without the coin, and for a crest
     * @type {Array<[string, ResultEntry]>}
     */
    let entries_to_show = $derived(
        [-1, 0, 1].map((coin) => result_table.resultForMessage(message, coin)),
    );
    /** Who the check was made on. May be a token or an actor
     * @type {(TokenDocument | Actor | null)}
     */
    let target = $derived(
        roll_data.target ? fromUuidSync(roll_data.target) : null,
    );
    // Creatures may shrug off damage. In attack flows this is decided when defending, but here nobody could
    let victim = $derived(roll_data.suffered ? (target?.actor ?? target) : null);
    let defenses = $derived(
        victim?.isOwner
            ? defensesAgainst(victim, {
                  type: roll_data.roll_type,
                  weapon: null,
                  area: true, // Whatever this is, it already found its victim
              }).filter((d) => !["double_dodge", "touch"].includes(d.id))
            : [],
    );
    let overrides = $state({});
    let target_consequences = $derived(
        applyDefenses(
            defenses.filter((d, i) => overrides[i] ?? d.active),
            final_result_key,
            relevantConsequences(
                final_result.target_penalties,
                roll_data.weapon,
            ),
        ).consequences,
    );

    // What a poison or the like does to whoever failed to resist it
    let failure = $derived.by(() => {
        if (final_result_key == "skull") return withLabels(roll_data.on_fail?.map(worsen));
        return final_result_key == "under" ? withLabels(roll_data.on_fail) : [];
    });

    // Who gets which consequences. Attack flows have their own window for this
    let consequences = $derived.by(() => {
        if (roll_data.in_flow) return [];
        return [
            [
                message.speakerActor,
                // Nobody attacked if damage was merely suffered
                roll_data.suffered
                    ? []
                    : [
                          ...relevantConsequences(
                              final_result.penalties,
                              roll_data.weapon,
                          ),
                          ...failure,
                      ],
            ],
            [
                target?.actor ?? target,
                target_consequences,
            ],
        ].filter(([actor, list]) => actor?.isOwner && list?.length);
    });

    let context = $derived({
        attacker: roll_data.suffered ? null : message.speakerActor,
        target,
        weapon: roll_data.weapon,
        type: roll_data.roll_type,
    });

    // If the die could not have made a difference, the coin has to be flipped
    let coin_hint = $derived.by(() => {
        if (roll_data.coin_result || roll_data.suffered) return null;
        if (result_table.isOpposed && !roll_data.target) return null; // Nobody to set the difficulty
        if (roll_data.difficulty > modifiers + 6) return "DS.roll.daunting";
        if (roll_data.difficulty <= modifiers) return "DS.roll.trivial";
        return null;
    });

    // Entice the gm to punish poor fools with a flip of the coin
    let glow_doom = $derived(
        game.user.isGM && message.speakerActor == getDoomedActor(),
    );

    // Modify this roll to have a flipped doomcoin. DSN integrated
    async function flipDoomcoin() {
        // Moves the result up or down by one
        let doomcoin = await new Roll("1d2").roll();
        let flip_value = doomcoin.total == 2 ? 1 : -1;
        await game.messages.get(message.id).update({
            [`flags.${game.system.id}.coin_result`]: flip_value,
            [`flags.${game.system.id}.coin_suspense`]: suspense(doomcoin),
        });
        if (game.user.isGM) {
            broadcastSetDoom(null); // The DM flipping the doomcoin implicitly undooms players
        } else {
            broadcastSetDoom(message.speakerActor ?? null);
        }
    }
</script>

<div class="roll-message">
    <h2 class="doomsong">
        <span>
            {#if roll_data.suffered}
                {game.i18n.format(`DS.roll.suffers.${roll_data.roll_type}`, { name: message.speakerActor?.name ?? "???" })}
            {:else}
                {loc(result_table.label)} - {message.speakerActor?.name ?? "???"}
            {/if}
        </span>
        {#if inSuspense(roll_data.coin_suspense)}
            <SpinningCoin />
        {:else if roll_data.coin_result === 0}
            <Coin onclick={flipDoomcoin} class={glow_doom ? "glow" : ""} />
        {:else}
            <Coin value={roll_data.coin_result} />
        {/if}
    </h2>
    <div class="doomsong dice">
        {#each die_results as die}
            {#if inSuspense(roll_data.roll_suspense)}
                <RollingDie />
            {:else}
                <Die value={die.result} discarded={die.discarded} />
            {/if}
        {/each}
        <span>+</span>
        <span>{modifiers}</span>
        <span>→</span>
        <span
            class={["result", { rolling: inSuspense(roll_data.roll_suspense) }]}
        >
            {roll.total}
        </span>
    </div>
    {#if coin_hint}
        <p class="doomsong"><b>{loc(coin_hint)}</b></p>
    {/if}
    {#if !inSuspense(roll_data.roll_suspense)}
        <div class="doomsong results">
            {#each entries_to_show as [result_key, result_entry]}
                <div class="result-key">
                    {#if result_key == "crest"}
                        <img class="critical" src={crest} alt="Crest" />
                    {:else if result_key == "skull"}
                        <img class="critical" src={skull} alt="Skull" />
                    {:else}
                        <span>
                            {result_key.toLocaleUpperCase()}
                        </span>
                    {/if}
                </div>
                <div
                    class={{
                        chosen:
                            final_result_key == result_key &&
                            !inSuspense(roll_data.coin_suspense),
                    }}
                >
                    <p>
                        <span class="label">{result_entry.label}.</span>
                        <span>{result_entry.text}</span>
                    </p>
                </div>
            {/each}
        </div>
        {#if !inSuspense(roll_data.coin_suspense)}
            {#each defenses as defense, i}
                <label class="doomsong defense">
                    <input
                        type="checkbox"
                        name="defense_{defense.id}"
                        checked={overrides[i] ?? defense.active}
                        onchange={(e) => (overrides[i] = e.target.checked)}
                    />
                    <span><b>{defense.name}.</b> {defense.text}</span>
                </label>
            {/each}
            {#each consequences as [actor, list]}
                <div class="doomsong consequences">
                    <b>{loc("DS.roll.apply")} {actor.name}</b>
                    {#each list as consequence (consequence)}
                        <Consequence {actor} {consequence} {context} />
                    {/each}
                </div>
            {/each}
        {/if}
    {/if}
</div>

<style lang="scss" module>
    .roll-message {
        h2 {
            display: flex;
            flex-direction: row;

            span {
                flex: 1;
            }
        }

        .dice {
            display: flex;
            flex-direction: row;

            .rolling.result {
                opacity: 0%;
            }

            span {
                font-size: x-large;
                font-weight: bold;
                padding-inline: 5px;
            }
        }

        .defense {
            display: flex;
            align-items: center;
            gap: 5px;
            padding-top: 5px;
        }

        .consequences {
            display: flex;
            flex-direction: column;
            padding-top: 5px;
        }

        .results {
            display: grid;
            grid-template: 1fr / 70px 1fr;
            //align-items: center;
            align-content: center;
            background-color: black;
            gap: 1px;

            // Force critical icons to be centered
            div {
                height: 100%;
                width: 100%;
                background-color: white;
                padding: 5px;
                display: flex;
                align-items: center;
                &.result-key {
                    justify-content: center;
                }

                .label {
                    font-weight: bold;
                }

                .critical {
                    width: 2em;
                    height: 2em;
                }
            }

            .chosen {
                background-color: gray;
            }
        }
    }
</style>

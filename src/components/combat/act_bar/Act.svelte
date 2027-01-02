<script>
    import { loc } from "../../../utils/loc";
    import { roll_spliterator } from "../../layout/spliterator/spliterator";
    import Componentizer from "../../layout/spliterator/Componentizer.svelte";
    import Die from "../../rolls/Die.svelte";
    import Figure from "./Figure.svelte";

    let {
        act,
        phase,
        current,
        past,
        combatants,
        moves,
        compact,
        highlighted,
        chosen,
        menu = $bindable(null),
    } = $props();

    let here = $derived(combatants.filter((c) => c.visible_dice.includes(act)));
    let players = $derived(here.filter((c) => c.actor?.type == "player"));
    let others = $derived(here.filter((c) => c.actor?.type != "player"));

    const isDone = (c) => c.spentIn(act) >= c.actionsIn(act);
    // All players act before any npc does
    let players_done = $derived(players.every(isDone));

    // Page references are of no use here
    const trim = (text) => text.replace(/\s*\[ds:\d+\]/g, "");
    const esc = (text) => foundry.utils.escapeHTML(text);

    let opportunity = $derived(
        act == 1 ? loc("DS.combat.opportunity_first") : game.i18n.format("DS.combat.opportunity", { act }),
    );

    function describe(combatant) {
        let text = `<b>${esc(combatant.name)}</b>`;
        if (!combatant.canSeeMoves(act)) return `${text}<p>${loc("DS.combat.moves.unknown")}</p>`;
        let list = combatant.movesIn(act).map((m) => `<li><b>${esc(m.name)}:</b> ${esc(trim(m.text))}</li>`);
        return text + (list.length ? `<ul>${list.join("")}</ul>` : `<p>${loc("DS.combat.moves.no_possible")}</p>`);
    }

    function clickFigure(combatant) {
        if (combatant.owner && phase == "set") {
            combatant.unsetDie(act);
        } else if (combatant.owner && current) {
            let key = `${combatant.id}-${act}`;
            menu = menu == key ? null : key;
        } else {
            combatant.ping();
        }
    }

    // A shortcut that skips the menu
    function toggleDone(combatant) {
        if (!combatant.owner || !current) return;
        menu = null;
        return isDone(combatant) ? combatant.unspendDie(act) : combatant.spendDie(act);
    }

    async function spend(combatant, ready_move = null) {
        await combatant.spendDie(act, ready_move);
        if (isDone(combatant)) menu = null;
    }
</script>

{#snippet move_list(list)}
    {#each list as move (move.id)}
        <span class="move" data-tooltip={esc(trim(move.text))} data-tooltip-class="doomsong actions"><b>{move.name}</b><span class="text">{trim(move.text)}</span></span>
    {:else}
        <span class="move none">{loc("DS.combat.moves.no_possible")}</span>
    {/each}
{/snippet}

{#snippet row(figures)}
    {#each figures as combatant (combatant.id)}
        <div class="figure-slot">
            <Figure
                {combatant}
                {highlighted}
                count={combatant.visible_dice.filter((d) => d == act).length}
                spent={combatant.spentIn(act)}
                tooltip={describe(combatant)}
                onclick={() => clickFigure(combatant)}
                oncontextmenu={() => toggleDone(combatant)}
            />
            {#if menu == `${combatant.id}-${act}` && current}
                <div class={{ menu: true, right: act > 3 }}>
                    <h2>{combatant.name}</h2>
                    {#each combatant.movesIn(act) as move (move.id)}
                        <div class="option">
                            <span>
                                <b>{move.name}:</b>
                                <Componentizer text={trim(move.text)} spliterators={[roll_spliterator(combatant.actor)]} />
                            </span>
                            {#if move.readies && !isDone(combatant)}
                                <button
                                    type="button"
                                    class="invert"
                                    disabled={combatant.system.ready_act != null}
                                    data-tooltip={combatant.system.ready_act != null
                                        ? loc("DS.combat.ready.only_one")
                                        : null}
                                    onclick={() => spend(combatant, move.name)}
                                >
                                    {loc("DS.combat.ready.do")}
                                </button>
                            {/if}
                        </div>
                    {:else}
                        <p>{loc("DS.combat.moves.no_possible")}</p>
                    {/each}
                    <div class="buttons">
                        {#if !isDone(combatant)}
                            <button type="button" onclick={() => spend(combatant)}>{loc("DS.combat.spend")}</button>
                        {/if}
                        {#if combatant.spentIn(act)}
                            <button type="button" class="invert" onclick={() => combatant.unspendDie(act)}>
                                {loc("DS.combat.unspend")}
                            </button>
                        {/if}
                    </div>
                </div>
            {/if}
        </div>
    {/each}
{/snippet}

<div class={{ act: true, current, past }}>
    <svelte:element
        this={chosen ? "button" : "div"}
        type={chosen ? "button" : undefined}
        class={{ head: true, settable: !!chosen }}
        onclick={chosen ? () => chosen.setDice(act) : undefined}
        role={chosen ? undefined : "group"}
    >
        <span class="title" data-tooltip={opportunity} data-tooltip-class="doomsong actions">
            <Die value={act} discarded={!here.length && phase != "set"} />
            <span class="elevated">{game.i18n.format("DS.combat.act", { act })}</span>
        </span>
        {#if !compact}
            {@render move_list(moves)}
        {/if}
    </svelte:element>

    {#if compact}
        <div class={{ flyout: true, right: act > 3 }}>
            {@render move_list(moves)}
            <i>{opportunity}</i>
        </div>
    {/if}

    <div class="who">
        {#if current && players.length && others.length}
            <span class="turn">{loc(players_done ? "DS.combat.npcs_act" : "DS.combat.players_first")}</span>
        {/if}
        {#if players.length}
            <div class="figures">{@render row(players)}</div>
        {/if}
        {#if others.length}
            <div class={{ figures: true, npcs: players.length, later: current && !players_done }}>
                {@render row(others)}
            </div>
        {/if}
    </div>
</div>

<style lang="scss">
    .act {
        position: relative;
        grid-row: 1 / 3;
        display: grid;
        grid-template-rows: subgrid;
        row-gap: 6px;
        min-width: 0;
        box-sizing: border-box;
        padding: 2px 6px 6px;
        border-right: 1px solid grey;

        &:last-child {
            border-right: none;
        }

        &.current {
            box-shadow: inset 0 0 0 3px var(--blood);
        }

        &.past {
            background: lightgrey;
            .head,
            .figures {
                opacity: 0.55;
            }
        }
    }

    .head {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        gap: 5px;
        width: 100%;
        height: auto;
        min-height: 0;
        padding: 3px;
        border: none;
        background: none;
        color: black;
        font-size: 14px;
        line-height: 1.15;
        text-align: start;
        white-space: normal;

        &.settable {
            cursor: pointer;
            &:hover,
            &:focus-visible {
                background: black;
                color: white;
            }
        }
    }

    .title {
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;

        @media (max-width: 1700px) {
            gap: 2px;
            .elevated {
                font-size: 17px;
            }
        }
    }

    .move {
        display: block;

        // Some creatures have a lot to say. The rest is in the tooltip
        .text {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 5;
            line-clamp: 5;
            overflow: hidden;
        }

        b {
            display: block;
            font-size: 16px;
        }

        &.none {
            font-style: italic;
        }
    }

    .who {
        min-height: 66px;
        padding-top: 7px;
        border-top: 1px solid grey;
    }

    .turn {
        display: block;
        margin-bottom: 6px;
        color: var(--blood);
        font-size: 14px;
    }

    .figures {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;

        &.npcs {
            margin-top: 6px;
            padding-top: 7px;
            border-top: 1px dashed grey;
        }

        // Not with opacity on the figures, as that would also fade an open menu
        &.later :global(.figure:not(:hover)) {
            opacity: 0.5;
        }
    }

    .figure-slot {
        position: relative;
    }

    .menu,
    .flyout {
        position: absolute;
        z-index: 10;
        top: 100%;
        left: 0;
        width: 300px;
        box-sizing: border-box;
        padding: 8px 10px;
        background: white;
        color: black;
        border: 2px solid black;
        display: flex;
        flex-direction: column;
        gap: 6px;

        &.right {
            left: auto;
            right: 0;
        }
    }

    .flyout {
        display: none;
        // Never in the way of the figures or their menus
        pointer-events: none;
    }
    .act:has(.head:hover, .head:focus-visible) .flyout {
        display: flex;
    }

    .menu {
        h2 {
            border: none;
        }

        p {
            margin: 0;
        }

        .option {
            display: flex;
            gap: 8px;
            align-items: flex-start;
            justify-content: space-between;

            & > button {
                flex: none;
            }
        }

        button {
            width: auto;
            height: auto;
            min-height: 30px;
            padding: 2px 10px;
            border: 2px solid black;
        }

        .buttons {
            display: flex;
            gap: 6px;
        }
    }
</style>

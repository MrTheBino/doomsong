<script>
    import { loc } from "../../../utils/loc";

    // Only for managing who takes part. What happens in a round is shown by the act bar
    let { context, highlighted } = $props();
    let combat = $derived(context.combat);
    let is_gm = game.user.isGM;
    let combatants = $derived(Array.from(combat?.combatants.svelte.values() ?? []).filter((c) => c.visible));
</script>

<div class="combat-tracker">
    {#if combat == null}
        <span>{loc("DS.combat.none")}</span>
    {:else}
        <h1>
            {game.i18n.format("DS.combat.round", { round: combat.system.round })}:
            {loc(`DS.combat.phase.${combat.system.phase}`)}
        </h1>
        <ul>
            {#each combatants as combatant (combatant.id)}
                <li class={{ hovered: highlighted != null && combatant.tokenId == highlighted }}>
                    <button
                        type="button"
                        class="invert who"
                        onclick={() => combatant.ping()}
                        data-tooltip={loc("DS.combat.ping")}
                    >
                        <img src={combatant.thumbnail} alt="" />
                        <span class="elevated clip-text">{combatant.name}</span>
                    </button>
                    {#if is_gm}
                        <button
                            type="button"
                            class="invert remove"
                            onclick={() => combatant.delete()}
                            aria-label={loc("DS.combat.remove")}
                            data-tooltip={loc("DS.combat.remove")}
                        >
                            <i class="fas fa-trash"></i>
                        </button>
                    {/if}
                </li>
            {/each}
        </ul>
        <div>{@html loc(`DS.combat.phase_detail.${combat.system.phase}`)}</div>
        {#if is_gm}
            <button type="button" onclick={() => combat.endCombat()}>{loc("DS.combat.control.end")}</button>
        {/if}
    {/if}
</div>

<style lang="scss">
    .combat-tracker {
        display: flex;
        flex-direction: column;
        gap: 8px;
        background-color: white;
        color: black;
        padding: 8px;
        overflow: hidden auto;

        button {
            font-family: inherit;
        }
    }

    ul {
        list-style: none;
        padding: 0;
    }

    li {
        display: flex;
        align-items: center;
        margin: 0;
        border-bottom: 1px solid black;

        &.hovered {
            background-color: lightgrey;
        }
    }

    .who {
        flex: 1;
        min-width: 0;
        height: auto;
        padding: 2px;
        border: none;
        background: none;
        display: flex;
        justify-content: flex-start;
        gap: 8px;

        img {
            flex: none;
            width: 40px;
            height: 40px;
            object-fit: cover;
            object-position: top;
            background: grey;
        }
    }

    .remove {
        flex: none;
        width: 34px;
        border: none;
        background: none;
    }
</style>

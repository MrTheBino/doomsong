<script>
    import { onDestroy } from "svelte";
    import { stop } from "../../../utils/handlers";

    /** @type {{
     *   combatant: Combatant,
     *   count?: number, How many dice it has here
     *   spent?: number, and how many of them were spent
     *   chosen?: boolean,
     *   highlighted: string | null, Id of the token hovered on the canvas
     *   tooltip?: string, Html
     *   onclick: () => void,
     *   oncontextmenu?: () => void
     * }} */
    let {
        combatant,
        count = 1,
        spent = 0,
        chosen = false,
        highlighted = null,
        tooltip = null,
        onclick,
        oncontextmenu = () => {},
    } = $props();

    let done = $derived(spent > 0 && spent >= count);
    let hovered_token = null;

    // Also highlight the token, if we can see it
    function enter(event) {
        let token = canvas.ready ? combatant.token?.object : null;
        if (!token?.visible) return;
        token._onHoverIn(event, { hoverOutOthers: true });
        hovered_token = token;
    }
    function leave(event) {
        if (hovered_token && !hovered_token.destroyed) hovered_token._onHoverOut(event);
        hovered_token = null;
    }
    onDestroy(() => leave(new PointerEvent("pointerleave")));
</script>

<button
    type="button"
    class={{
        figure: true,
        npc: combatant.actor?.type != "player",
        chosen,
        done,
        hovered: highlighted != null && combatant.tokenId == highlighted,
    }}
    aria-label={combatant.name}
    data-tooltip={tooltip ?? foundry.utils.escapeHTML(combatant.name)}
    data-tooltip-class="doomsong actions"
    onclick={() => onclick()}
    oncontextmenu={(e) => (stop(e), oncontextmenu())}
    onpointerenter={enter}
    onpointerleave={leave}
>
    <img src={combatant.thumbnail} alt="" />
    {#if count - spent > 1}
        <span class="count">×{count - spent}</span>
    {/if}
    {#if done}
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1L9 9M9 1L1 9" /></svg>
    {/if}
</button>

<style lang="scss">
    .figure {
        position: relative;
        display: block;
        flex: none;
        width: var(--figure);
        height: var(--figure);
        min-height: 0;
        padding: 0;
        border: 2px solid black;
        background: white;
        cursor: pointer;

        &.npc {
            background: black;
        }

        &.chosen {
            outline: 3px solid var(--blood);
        }

        &.hovered,
        &:hover,
        &:focus-visible {
            box-shadow: 0 0 0 3px grey;
        }

        &.done img {
            opacity: 0.45;
        }

        img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: top;
        }

        svg {
            position: absolute;
            inset: 0;
            stroke: var(--blood);
            stroke-width: 1;
        }

        .count {
            position: absolute;
            top: -7px;
            right: -7px;
            padding: 1px 4px;
            background: var(--blood);
            color: white;
            font-size: 14px;
            line-height: 1.1;
        }
    }
</style>

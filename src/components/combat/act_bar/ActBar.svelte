<script>
    import { DOOMSONG } from "../../../consts";
    import { describeMove } from "../../../documents/combat";
    import default_moves from "../../../models/actors/player_moves.json";
    import { loc } from "../../../utils/loc";
    import Act from "./Act.svelte";
    import Figure from "./Figure.svelte";

    let { context, highlighted = null } = $props();

    const ACTS = [1, 2, 3, 4, 5, 6];
    const is_gm = game.user.isGM;
    const compact_key = DOOMSONG.settings.combat.compact_bar.key;

    let compact = $state(game.settings.get(game.system.id, compact_key));
    let chosen_id = $state(null); // Whose dice we are setting
    let menu = $state(null); // Which figure has its menu open, as "id-act"

    let combat = $derived(context?.combat);
    let phase = $derived(combat?.system.phase);
    let act = $derived(combat?.system.act);

    // Fallen or hidden combatants are not shown
    let combatants = $derived(
        Array.from(combat?.combatants.svelte.values() ?? []).filter((c) => {
            c.actor?.effects.svelte?.size; // Statuses are not reactive, but effects are
            return c.visible && !c.isDefeated;
        }),
    );

    const isPlayer = (c) => c.actor?.type == "player";
    const hiddenDice = (c) => c.visible_dice.length < c.system.set_dice.length;
    const mayBeHiding = (c) => !c.observer && !c.friendly;

    // Those that can not be found in any act yet
    let waiting = $derived.by(() => {
        switch (phase) {
            case "begin":
                return combatants;
            case "set":
                // Do not give away whether the dice of a foe are set already
                return combatants.filter((c) => c.canSetDie() || (mayBeHiding(c) && !c.visible_dice.length));
            case "acts":
                return combatants.filter(hiddenDice);
            default:
                return [];
        }
    });

    let settable = $derived(phase == "set" ? combatants.filter((c) => c.owner && c.canSetDie()) : []);
    // Players usually have just one. For the GM, start with the npcs, as the players take care of themselves
    let chosen = $derived(
        settable.find((c) => c.id == chosen_id) ?? settable.find((c) => !is_gm || !isPlayer(c)) ?? null,
    );

    let readied = $derived(combatants.filter((c) => c.system.ready_act != null));

    // The moves printed on the bar are those of whoever we are setting dice for, or our own character, or what every player can do
    let reference = $derived(
        (phase == "set" && chosen) || (!is_gm && combatants.find((c) => c.owner && isPlayer(c))) || null,
    );
    function movesFor(act) {
        if (reference?.hasMovesDefined) return reference.movesIn(act);
        return default_moves[act].map((id) =>
            describeMove(id, { name: `DS.player_moves.${id}.name`, text: `DS.player_moves.${id}.text` }),
        );
    }

    let everyone_done = $derived(
        phase == "acts" && combatants.every((c) => c.spentIn(act) >= c.actionsIn(act)),
    );

    let hint = $derived(
        {
            begin: "DS.combat.hint.begin",
            set: settable.length ? (is_gm ? "DS.combat.hint.set_gm" : "DS.combat.hint.set") : "DS.combat.hint.set_done",
            acts: "DS.combat.hint.acts",
            end: "DS.combat.hint.end",
            retreat: "DS.combat.hint.retreat",
        }[phase],
    );

    function toggleCompact() {
        compact = !compact;
        game.settings.set(game.system.id, compact_key, compact);
    }

    // Advancing takes several updates, so do not let impatient clicks skip a phase
    let busy = $state(false);
    async function advance(method) {
        if (busy) return;
        busy = true;
        menu = null;
        try {
            await combat[method]();
        } finally {
            busy = false;
        }
    }

    function closeMenu(event) {
        if (!event.target.closest?.(".figure-slot")) menu = null;
    }
</script>

<svelte:window onpointerdown={closeMenu} />

{#if combat}
    <div class={{ bar: true, aside: waiting.length }}>
        <div class="status">
            <div class="round">
                <span>{game.i18n.format("DS.combat.round", { round: combat.system.round })}</span>
                <button
                    type="button"
                    class="plain"
                    onclick={toggleCompact}
                    aria-label={loc(compact ? "DS.combat.expand" : "DS.combat.compact")}
                    data-tooltip={loc(compact ? "DS.combat.expand" : "DS.combat.compact")}
                >
                    <i class="fas {compact ? 'fa-chevron-down' : 'fa-chevron-up'}"></i>
                </button>
            </div>
            <h1>{phase == "acts" ? game.i18n.format("DS.combat.act", { act }) : loc(`DS.combat.phase.${phase}`)}</h1>
            <p class="hint">{loc(hint)}</p>
            {#if phase == "set" && chosen}
                <p class="hint"><b>{game.i18n.format("DS.combat.setting_for", { name: chosen.name })}</b></p>
            {/if}
            {#if readied.length}
                <span class="label">{loc("DS.combat.ready.label")}</span>
                {#each readied as combatant (combatant.id)}
                    <button
                        type="button"
                        class="invert readied"
                        disabled={!combatant.owner}
                        onclick={() => combatant.spendReadyDie()}
                        data-tooltip={combatant.owner ? loc("DS.combat.ready.use") : null}
                    >
                        <b>{combatant.name}</b>: {loc(combatant.system.ready_move)}
                    </button>
                {/each}
            {/if}
            {#if is_gm}
                <div class="controls">
                    <button
                        type="button"
                        class="invert"
                        disabled={busy || (phase == "begin" && combat.system.round == 1)}
                        onclick={() => advance("prevPhase")}
                        aria-label={loc("DS.combat.control.prev")}
                        data-tooltip={loc("DS.combat.control.prev")}
                    >
                        <i class="fas fa-arrow-left"></i>
                    </button>
                    <button
                        type="button"
                        class={{ next: true, ready: everyone_done }}
                        disabled={busy}
                        onclick={() => advance("nextPhase")}
                    >
                        {loc(`DS.combat.control.after_${phase}`)}
                    </button>
                </div>
            {/if}
        </div>

        {#if waiting.length}
            <div class="waiting">
                <span class="label">{loc(`DS.combat.waiting.${phase}`)}</span>
                <div class="figures">
                    {#each waiting as combatant (combatant.id)}
                        <Figure
                            {combatant}
                            {highlighted}
                            count={phase == "set" && combatant.owner
                                ? combatant.round_dice - combatant.system.set_dice.length
                                : 1}
                            chosen={phase == "set" && combatant == chosen}
                            onclick={() => {
                                if (settable.includes(combatant)) chosen_id = combatant.id;
                                else combatant.ping();
                            }}
                        />
                    {/each}
                </div>
            </div>
        {/if}

        {#each ACTS as n (n)}
            <Act
                act={n}
                {phase}
                current={phase == "acts" && n == act}
                past={phase == "acts" && n < act}
                {combatants}
                moves={movesFor(n)}
                {compact}
                {highlighted}
                {chosen}
                bind:menu
            />
        {/each}
    </div>
{/if}

<style lang="scss">
    .bar {
        --blood: #b3161b;
        --figure: 48px;
        @media (max-width: 1700px) {
            --figure: 38px;
        }
        pointer-events: all;
        // The acts share these two rows, so that all portraits start at the same height
        display: grid;
        grid-template: auto 1fr / 156px repeat(6, minmax(0, 1fr));
        &.aside {
            grid-template-columns: 156px 122px repeat(6, minmax(0, 1fr));
        }
        width: 100%;
        box-sizing: border-box;
        color: black;
        background: white;
        border: 14px solid transparent;
        border-image: url("$assets/frames/DoomBorder.png") 44 / 14px stretch;
        background-clip: padding-box;
        font-size: 15px;
        line-height: 1.2;
        user-select: none;

        :global(button) {
            font-family: inherit;
        }
    }

    .status {
        grid-row: 1 / 3;
        box-sizing: border-box;
        padding: 2px 8px 4px 4px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        border-right: 2px solid black;

        h1 {
            font-size: 28px;
            line-height: 1;
            border: none;
        }

        .round {
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .hint {
            margin: 0;
            font-size: 14px;
        }

        .readied {
            flex: none;
            height: auto;
            min-height: 30px;
            padding: 3px;
            display: block;
            white-space: normal;
            text-align: start;
            font-size: 14px;
            line-height: 1.15;
            border: 2px solid black;
        }

        .controls {
            margin-top: auto;
            display: flex;
            gap: 4px;

            button {
                height: auto;
                min-height: 34px;
                flex: 0 0 34px;
                padding: 2px;
                border: 2px solid black;
            }
            .next {
                flex: 1;
                font-size: 15px;
                white-space: normal;
                line-height: 1.1;
                &.ready {
                    background: var(--blood);
                }
            }
        }
    }

    .plain {
        width: 28px;
        height: 24px;
        min-height: 0;
        padding: 0;
        border: none;
        background: none;
        color: black;
    }

    .waiting {
        grid-row: 1 / 3;
        box-sizing: border-box;
        padding: 2px 6px;
        border-right: 2px solid black;
        display: flex;
        flex-direction: column;
        gap: 5px;

        .figures {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            padding-top: 4px;
        }
    }
</style>

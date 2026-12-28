<script>
    import { DOOMSONG } from "../../consts";
    import { loc } from "../../utils/loc";

    /** @import {Consequence} from "../../utils/roll.svelte" */

    /** @type {({
      consequence: Consequence,
      actor: Actor
    })}*/
    let { consequence, actor } = $props();

    let disabled = $derived(
        actor.permission < CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
    );
    // Just a reminder for whoever clicked. Some things may well be applied twice
    let applied = $state(false);

    /** Some consequences leave a choice, and get one button per option. Null if there is nothing to choose
     * @type {({value: string, label: string}[] | null)}
     */
    let choices = $derived.by(() => {
        if (consequence.condition_choice) {
            return consequence.condition_choice.map((key) => ({
                value: key,
                label: loc(`DS.conditions.${key}`),
            }));
        } else if (consequence.mend) {
            return Array.from(actor.effects.svelte.values())
                .filter((e) => actor.injuries.includes(e))
                .filter((e) => consequence.mend == "heal" || !e.flags[DOOMSONG.id].mending)
                .map((e) => ({ value: e.id, label: e.name }));
        }
        return null;
    });

    async function apply(choice = null) {
        if (disabled) return;
        await actor.applyConsequence(consequence, choice);
        applied = true;
    }
</script>

{#if choices}
    <div class={{ choices: true, disabled }}>
        <span>{consequence.label}:</span>
        {#each choices as { value, label } (value)}
            <button type="button" class={{ disabled, applied }} onclick={() => apply(value)}>
                {label}
            </button>
        {:else}
            <span>{loc("DS.consequence.no_injury")}</span>
        {/each}
    </div>
{:else}
    <button type="button" class={{ disabled, applied }} onclick={() => apply()}>
        {consequence.label}
    </button>
{/if}

<style lang="scss">
    button {
        padding: 5px;
        margin: 5px;
        height: unset;

        cursor: pointer;

        &.applied::after {
            content: " ✓";
        }
    }

    .choices {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        margin: 5px;

        button {
            margin: 2px;
        }
    }
</style>

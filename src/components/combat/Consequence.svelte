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
        } else if (consequence.worn_armor && actor.system.worn_armor.length) {
            return asChoices(actor.system.worn_armor);
        } else if (consequence.blocked_with) {
            return asChoices(
                Array.from(actor.items.svelte.values()).filter(
                    (i) =>
                        i.system.ready &&
                        (i.type == "weapon" || i.system.is_shield),
                ),
            );
        } else if (consequence.mend) {
            return Array.from(actor.effects.svelte.values())
                .filter((e) => actor.injuries.includes(e))
                .filter((e) => consequence.mend == "heal" || !e.flags[DOOMSONG.id].mending)
                .map((e) => ({ value: e.id, label: e.name }));
        }
        return null;
    });

    function asChoices(documents) {
        return documents.map((d) => ({ value: d.id, label: d.name }));
    }

    async function apply(choice = null) {
        if (disabled) return;
        applied = (await actor.applyConsequence(consequence, choice)) !== false;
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
            <span>{loc(consequence.mend ? "DS.consequence.no_injury" : "DS.consequence.no_item")}</span>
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

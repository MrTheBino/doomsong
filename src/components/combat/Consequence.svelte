<script>
    import { DOOMSONG } from "../../consts";
    import { loc } from "../../utils/loc";
    import {
        findVictims,
        fumbledWeapons,
        heldItems,
    } from "../../utils/consequence_choices";

    /** @import {Consequence} from "../../utils/roll.svelte" */
    /** @import {ConsequenceContext} from "../../utils/consequence_choices" */

    /** @type {({
      consequence: Consequence,
      actor: Actor,
      context?: ConsequenceContext
    })}*/
    let { consequence, actor, context = {} } = $props();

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
        } else if (consequence.blocked_with || consequence.drop_held) {
            return asChoices(heldItems(actor));
        } else if (consequence.weapon_fate) {
            return fumbledWeapons(actor, context).flatMap((item) =>
                (consequence.weapon_fate == "break" ? ["break"] : ["lose", "break"]).map((fate) => ({
                    value: `${fate}:${item.id}`,
                    label: game.i18n.format(`DS.consequence.${fate}_weapon`, {
                        item: item.name,
                    }),
                })),
            );
        } else if (consequence.steal) {
            return Array.from(actor.items.svelte.values())
                .filter((i) => ["gear", "weapon", "armor"].includes(i.type) && i.system.quantity > 0)
                .map((i) => ({ value: i.id, label: i.name }));
        } else if (consequence.victim) {
            return findVictims(consequence.victim, context).map((t) => ({
                value: t.uuid,
                label: t.name,
                // Anyone can roll for damage, but not apply it
                disabled: !consequence.suffer && !t.actor.isOwner,
            }));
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

    let nothing_to_choose = $derived(
        consequence.mend
            ? "DS.consequence.no_injury"
            : consequence.victim
              ? "DS.consequence.no_victim"
              : consequence.steal
                ? "DS.consequence.nothing_to_steal"
                : "DS.consequence.no_item",
    );

    async function apply(choice = null) {
        if (disabled) return;
        applied =
            (await actor.applyConsequence(consequence, choice, context)) !==
            false;
    }
</script>

{#if choices}
    <div class={{ choices: true, disabled }}>
        <span>{consequence.label}:</span>
        {#each choices as { value, label, disabled: off } (value)}
            <button type="button" class={{ disabled: disabled || off, applied }} disabled={off} onclick={() => apply(value)}>
                {label}
            </button>
        {:else}
            <span>{loc(nothing_to_choose)}</span>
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

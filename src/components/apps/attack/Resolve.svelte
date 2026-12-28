<script>
    import {
        FALLBACK_RESULT_TABLE,
        relevantConsequences,
        resultTables,
    } from "../../../utils/roll.svelte";
    import Consequence from "../../combat/Consequence.svelte";
    import Portrait from "../../fields/Portrait.svelte";
    import { loc } from "../../../utils/loc";
    import { applyDefenses } from "../../../utils/defense_text";
    import { applyEffects } from "../../../utils/effect_text";
    import { withLabels } from "../../../utils/consequence_labels";

    /** @import { AttackFlow } from "../../../apps/dodge_prompt.svelte" */

    /**
     * @type {{flow: AttackFlow, attacker: Actor, defender: Actor}}
     */
    let { flow, attacker, defender } = $props();

    let context = $derived({
        attacker,
        target: fromUuidSync(flow.target),
        weapon: flow.attack.weapon,
        type: flow.attack.type,
    });

    let message = $derived(game.messages.get(flow.message_id));
    let [key, entry] = $derived.by(() => {
        if (!message) return [null, null];
        let table = resultTables()[flow.attack.type] ?? FALLBACK_RESULT_TABLE;
        return table.resultForMessage(message);
    });
    let outcome = $derived(
        applyDefenses(
            flow.defenses ?? [],
            key,
            relevantConsequences(entry?.target_penalties, flow.attack.weapon),
        ),
    );
    let is_attack = $derived(flow.attack.type.startsWith("attack"));

    // Other parts of the damage tables, that some creatures always inflict
    function findEntry(label) {
        for (let table of Object.values(resultTables())) {
            if (!table.raw_table.id.startsWith("attack")) continue;
            for (let key of Object.keys(table.results)) {
                let entry = table.resultEntry(key)[1];
                if (entry.label == label) return entry.target_penalties;
            }
        }
        return [];
    }

    // Whatever else the attack does, such as poison
    let effects = $derived(
        applyEffects(
            key ? (flow.attack.effects ?? []) : [],
            {
                key,
                is_attack,
                blocked:
                    is_attack &&
                    !flow.attack.no_block &&
                    flow.blocking &&
                    flow.footing_spent > 0 &&
                    !!defender.system.shield,
            },
            outcome.consequences,
            findEntry,
        ),
    );
    let attacker_consequences = $derived([
        ...relevantConsequences(entry?.penalties, flow.attack.weapon),
        ...withLabels(effects.attacker),
        ...withLabels(outcome.notes.flatMap((n) => n.attacker ?? [])),
    ]);
    let defender_consequences = $derived.by(() => {
        let list = withLabels(effects.target);
        // Decayed armor does not survive being hit
        let decayed = defender.system.worn_armor[0]?.system.properties.has("decayed");
        let damaged = is_attack && outcome.consequences.length;
        if (decayed && damaged) {
            list.push({
                label: loc("DS.consequence.decayed"),
                worn_armor: "destroy",
            });
        }
        return list;
    });
</script>

<div class="container">
    <div class="row">
        <div class="col">
            <Portrait doc={attacker} />
        </div>
        <div class="col">
            <Portrait doc={defender} />
        </div>
    </div>
    <div class="row desc">
        <p class="col">
            <span class="bold"> {entry?.label}. </span>
            {entry?.text}
        </p>
        {#each outcome.notes as note}
            <p class="col-12 defense">
                <i class="fas fa-shield-halved"></i>
                <span class="bold">{note.name}.</span>
                {note.text}
            </p>
        {/each}
        {#each effects.notes as note}
            <p class="col-12 effect">
                <i class="fas fa-burst"></i>
                {#if note.name}<span class="bold">{note.name}.</span>{/if}
                {note.text}
            </p>
        {/each}
    </div>
    <div class="row">
        <div class="col participant">
            {#each attacker_consequences as consequence}
                <Consequence actor={attacker} {consequence} {context} />
            {/each}
        </div>
        <div class="col participant">
            {#each defender_consequences as consequence}
                <Consequence actor={defender} {consequence} {context} />
            {/each}
        </div>
    </div>
</div>

<style lang="scss">
    .col:nth-child(2) {
        border-left: solid black 1px;
    }

    .desc {
        border-bottom: solid black 1px;
        border-top: solid black 1px;
    }

    p {
        padding-top: 1em;
        .bold {
            font-weight: bold;
        }
        text-align: center;
    }

    p.defense,
    p.effect {
        padding-top: 0;
    }

    .participant {
        display: flex;
        flex-direction: column;
    }
</style>

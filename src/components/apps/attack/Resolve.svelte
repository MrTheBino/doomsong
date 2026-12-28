<script>
    import {
        FALLBACK_RESULT_TABLE,
        relevantConsequences,
        resultTables,
    } from "../../../utils/roll.svelte";
    import Consequence from "../../combat/Consequence.svelte";
    import Portrait from "../../fields/Portrait.svelte";
    import { loc } from "../../../utils/loc";

    /** @import { AttackFlow } from "../../../apps/dodge_prompt.svelte" */

    /**
     * @type {{flow: AttackFlow, attacker: Actor, defender: Actor}}
     */
    let { flow, attacker, defender } = $props();

    let message = $derived(game.messages.get(flow.message_id));
    let [key, entry] = $derived.by(() => {
        if (!message) return [null, null];
        let table = resultTables()[flow.attack.type] ?? FALLBACK_RESULT_TABLE;
        return table.resultForMessage(message);
    });
    let attacker_consequences = $derived(
        relevantConsequences(entry?.penalties, flow.attack.weapon),
    );
    let defender_consequences = $derived.by(() => {
        let list = relevantConsequences(
            entry?.target_penalties,
            flow.attack.weapon,
        );
        // Decayed armor does not survive being hit
        let decayed = defender.system.worn_armor[0]?.system.properties.has("decayed");
        let damaged = flow.attack.type.startsWith("attack") && list.length;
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
    </div>
    <div class="row">
        <div class="col participant">
            {#each attacker_consequences as consequence}
                <Consequence actor={attacker} {consequence} />
            {/each}
        </div>
        <div class="col participant">
            {#each defender_consequences as consequence}
                <Consequence actor={defender} {consequence} />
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

    .participant {
        display: flex;
        flex-direction: column;
    }
</style>

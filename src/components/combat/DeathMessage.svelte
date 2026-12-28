<script>
    import { loc } from "../../utils/loc";
    import { withLabels } from "../../utils/consequence_labels";
    import Consequence from "./Consequence.svelte";

    /** @import {DeathReminder} from "../../utils/death_text" */

    let { message } = $props();

    /** @type {{actor: string, name: string, reminders: DeathReminder[]}} */
    let data = $derived(message.doomsong);
    let deceased = $derived(fromUuidSync(data.actor));
    let actor = $derived(deceased?.actor ?? deceased); // May be a token
</script>

<div class="doomsong">
    <h2>{game.i18n.format("DS.death.title", { name: data.name })}</h2>
    {#each data.reminders as { name, creature, text, adjacent }}
        <p>
            <b>{creature == data.name ? name : `${creature}: ${name}`}.</b>
            {text}
        </p>
        {#if actor}
            {#each withLabels(adjacent) as consequence}
                <Consequence
                    {actor}
                    consequence={{ ...consequence, victim: "adjacent" }}
                    context={{ target: deceased }}
                />
            {/each}
        {/if}
    {/each}
    {#if data.loot.length}
        <p><b>{loc("DS.death.loot")}:</b> {data.loot.join(", ")}</p>
    {/if}
</div>

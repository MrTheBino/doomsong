<script>
    import { loc } from "../../../utils/loc";
    import ProsemirrorField from "../../fields/ProsemirrorField.svelte";
    import UpdateCheckbox from "../../fields/UpdateCheckbox.svelte";
    let { context } = $props();
    let actor = $derived(context.actor);

    function nameOf(member) {
        return (
            (member.actor && fromUuidSync(member.actor)?.name) ||
            member.name ||
            member.rank
        );
    }
</script>

<div class="container">
    <h1>{loc("DS.guild.contract")}</h1>
    <ProsemirrorField doc={actor} path="system.contract"></ProsemirrorField>
    <h2>{loc("DS.guild.signatures")}</h2>
    <div class="signatures">
        {#each Object.entries(actor.system.roster) as [id, member] (id)}
            <label class={{ signed: member.signed }}>
                <UpdateCheckbox name="signed" doc={actor} path="system.roster.{id}.signed" />
                {nameOf(member)}
            </label>
        {:else}
            <p>{loc("DS.guild.no_members")}</p>
        {/each}
    </div>
</div>

<style lang="scss">
    .signatures {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }

    label {
        display: flex;
        align-items: center;

        &.signed {
            font-style: italic;
            font-size: larger;
        }
    }
</style>

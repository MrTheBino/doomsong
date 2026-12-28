<script>
    import { ROSTER_STATUSES } from "../../../models/actors/guild";
    import { stop } from "../../../utils/handlers";
    import { loc } from "../../../utils/loc";
    import DeleteButton from "../../fields/DeleteButton.svelte";
    import UpdateInput from "../../fields/UpdateInput.svelte";
    import UpdateSelect from "../../fields/UpdateSelect.svelte";
    import ViewButton from "../../fields/ViewButton.svelte";
    let { app, context } = $props();
    let actor = $derived(context.actor);
    let edit = $derived(app.isEditable);

    let status_options = Object.fromEntries(
        ROSTER_STATUSES.map((s) => [s, loc(`DS.guild.statuses.${s}`)]),
    );

    // The living first. Otherwise in the order they were added
    let members = $derived(
        Object.entries(actor.system.roster)
            .map(([id, member]) => ({
                id,
                member,
                // Might be null if deleted, in which case we still know their name
                linked: member.actor ? fromUuidSync(member.actor) : null,
            }))
            .sort(
                (a, b) =>
                    ROSTER_STATUSES.indexOf(a.member.status) -
                    ROSTER_STATUSES.indexOf(b.member.status),
            ),
    );

    function traitsOf(linked) {
        return Object.values(linked.system?.traits ?? {})
            .map((t) => t.text)
            .join(", ");
    }

    function remove(id) {
        actor.update({ [`system.roster.-=${id}`]: null });
    }
</script>

<div class="container">
    <div class="roster">
        <b>{loc("DS.guild.name")}</b>
        <b>{loc("DS.guild.rank")}</b>
        <b>{loc("DS.guild.traits")}</b>
        <b>{loc("DS.guild.status")}</b>
        <span></span>
        {#each members as { id, member, linked } (id)}
            {@const path = `system.roster.${id}`}
            <div class={["name", member.status]}>
                {#if linked}
                    <img class="thumbnail" src={linked.img} alt="" />
                    <span>{linked.name}</span>
                {:else}
                    <UpdateInput name="name" doc={actor} path="{path}.name" type="text" />
                {/if}
            </div>
            <UpdateInput name="rank" doc={actor} path="{path}.rank" type="text" />
            {#if linked}
                <span>{traitsOf(linked)}</span>
            {:else}
                <UpdateInput name="traits" doc={actor} path="{path}.traits" type="text" />
            {/if}
            <UpdateSelect name="status" doc={actor} path="{path}.status" options={status_options} />
            <div class="controls">
                {#if linked?.testUserPermission(game.user, "LIMITED")}
                    <ViewButton doc={linked} />
                {/if}
                {#if edit}
                    <DeleteButton label={loc("DS.controls.remove")} callback={() => remove(id)} />
                {/if}
            </div>
        {/each}
    </div>
    {#if edit}
        <p>{loc("DS.guild.roster_hint")}</p>
        <div class="buttons">
            <button type="button" onclick={(e) => (stop(e), actor.system.addMember())}>
                {loc("DS.guild.add_member")}
            </button>
            {#if members.length == 0}
                <button type="button" onclick={(e) => (stop(e), actor.system.addFounders())}>
                    {loc("DS.guild.add_founders")}
                </button>
            {/if}
        </div>
    {/if}
</div>

<style lang="scss">
    .roster {
        display: grid;
        grid-template-columns: 3fr 2fr 3fr 7em auto;
        gap: 3px;
        align-items: center;
    }

    .name {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 5px;

        img {
            height: 32px;
            background-color: grey;
        }

        &.deceased {
            text-decoration: line-through;

            :global(input) {
                text-decoration: line-through;
            }
        }

        &.retired {
            opacity: 60%;
        }
    }

    .controls,
    .buttons {
        display: flex;
        flex-direction: row;
    }

    .buttons button {
        flex: 1;
    }
</style>

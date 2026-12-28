<script>
    import { DoomsongItem } from "../../../documents/item.svelte";
    import { stop } from "../../../utils/handlers";
    import { loc } from "../../../utils/loc";
    import ViewAnything from "../../items/ViewAnything.svelte";
    import { DragArea } from "../../layout/dnd/dnd.svelte";
    import SortableDocumentListActorImpl from "../../layout/dnd/SortableDocumentListActorImpl.svelte";

    let { app, context } = $props();
    let actor = $derived(context.actor);
    let edit = $derived(app.isEditable);
    let gear = $derived(
        Array.from(actor.items.svelte.values()).filter(
            (i) => i.type != "ability",
        ),
    );

    const LISTS = [
        { category: "equipment", steady_supply: false },
        { category: "steady_supply", steady_supply: true },
    ];

    // Keep these stable, as they are compared when dragging
    let areas = $derived(
        LISTS.map(
            ({ category }) =>
                new DragArea({
                    document_class: DoomsongItem,
                    type: "item",
                    collection: actor.items,
                    category,
                }),
        ),
    );

    function createGear(e, type) {
        stop(e);
        actor.createEmbeddedDocuments("Item", [{ type, name: `New ${type}` }]);
    }
</script>

<div class="container">
    <div class="row">
        {#snippet child(drag_gear)}
            <ViewAnything doc={drag_gear.doc} {edit} />
        {/snippet}
        {#each LISTS as { category, steady_supply }, index}
            <div class={["col-6", category]}>
                <h1 data-tooltip={loc(`DS.guild.${category}_tooltip`)}>
                    {loc(`DS.guild.${category}`)}
                </h1>
                <SortableDocumentListActorImpl
                    {actor}
                    {child}
                    documents={gear.filter((i) => i.system.steady_supply == steady_supply)}
                    area={areas[index]}
                    update_mod={() => ({ "system.steady_supply": steady_supply })}
                />
            </div>
        {/each}
    </div>

    {#if edit}
        <div class="row">
            {#each ["gear", "weapon", "armor"] as type}
                <button type="button" class="col-4" onclick={(e) => createGear(e, type)}>
                    {loc(`DS.player.add_${type}`)}
                </button>
            {/each}
        </div>
    {/if}
</div>

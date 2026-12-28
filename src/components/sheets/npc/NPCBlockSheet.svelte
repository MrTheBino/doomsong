<script>
    import TraitDisplay from "../../fields/TraitDisplay.svelte";
    import Portrait from "../../fields/Portrait.svelte";
    import Shield from "../../combat/Shield.svelte";
    import Moves from "../../combat/Moves.svelte";
    import Componentizer from "../../layout/spliterator/Componentizer.svelte";
    import { roll_spliterator } from "../../layout/spliterator/spliterator";
    import { stop } from "../../../utils/handlers";
    import { loc } from "../../../utils/loc";
    import { moveGear } from "../../../utils/theft";
    let { app, context } = $props();
    let actor = $derived(context.actor);
    let edit = $derived(app.isEditable);
    let spliterators = $derived(actor.isOwner ? [roll_spliterator(actor)] : []);
    let has_portrait = $derived(actor.img && actor.img !== actor.constructor.getDefaultArtwork(actor._source).img);

    // Whatever it carries, most likely because it stole it
    let gear = $derived(
        Array.from(actor.items.svelte.values()).filter((i) => i.type != "ability"),
    );
    function ownerOf(item) {
        let uuid = item.flags.doomsong?.stolen_from;
        return uuid ? fromUuidSync(uuid) : null;
    }

    // Show the portrait in full size
    function showPortrait(e) {
        stop(e);
        new foundry.applications.apps.ImagePopout({
            src: actor.img,
            uuid: actor.uuid,
            window: { title: actor.name },
        }).render({ force: true });
    }
</script>

<div class="frame-body">
    <div class="header">
        {#if has_portrait}
            <Portrait doc={actor} path="img" height="130px" style="max-width: 110px; cursor: pointer" onclick={showPortrait} />
        {/if}
        <div class="identity">
            <h1>{context.actor.name}</h1>
            <div class="traits">
                {#each Object.values(actor.system.traits) as trait, index}
                    {#if index > 0}
                        <span>•</span>
                    {/if}
                    <TraitDisplay {trait}></TraitDisplay>
                {/each}
            </div>
            {#if edit}
                <button onclick={(e) => (stop(e), app.toggleEdit())}
                    >Edit</button
                >
            {/if}
        </div>
        <Shield {actor} --size="140px" />
    </div>
    <div class="abilities">
        {#each actor.system.abilities as ability}
            <p class="ability">
                <span class="name">
                    {ability.name}.
                </span>
                <span class="text">
                    <Componentizer text={ability.system.sorted_ranks[0]?.text} {spliterators} />
                </span>
            </p>
        {/each}
    </div>
    {#if gear.length}
        <div class="gear">
            <span class="name">{loc("DS.gear.carries")}:</span>
            {#each gear as item (item.id)}
                <span class="item">
                    <button type="button" onclick={(e) => (stop(e), item.sheet.render({ force: true }))}>
                        {item.name}{item.system.quantity > 1 ? ` (${item.system.quantity})` : ""}
                    </button>
                    {#if edit && ownerOf(item)}
                        <button
                            type="button"
                            aria-label={game.i18n.format("DS.gear.give_back", { name: ownerOf(item).name })}
                            data-tooltip={game.i18n.format("DS.gear.give_back", { name: ownerOf(item).name })}
                            onclick={(e) => (stop(e), moveGear(item, ownerOf(item), "returned"))}
                        >
                            <i class="fas fa-rotate-left"></i>
                        </button>
                    {/if}
                </span>
            {/each}
        </div>
    {/if}
    <Moves style="width: 100%" {actor} moves={actor.system.moves} />
    <div class="bio">
        <h2>Wants</h2>
        <div>
            {@html actor.system.wants}
        </div>
        <h2>Hates</h2>
        <div>
            {@html actor.system.hates}
        </div>
        <h2>Notes</h2>
        <div>
            {@html actor.system.notes}
        </div>
    </div>
</div>

<style lang="scss" module>
    .frame-body {
        display: flex;
        flex-direction: column;
        align-items: center;

        .header,
        .acts,
        .abilities,
        .traits {
            width: 100%;
        }

        .header {
            display: flex;
            flex-direction: row;
            border-bottom: solid black 2px;
            align-items: center;

            .identity {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                align-items: center;

                h1 {
                    text-align: center;
                    overflow-wrap: anywhere;
                }

                .traits {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: wrap;
                    justify-content: center;
                    padding-bottom: 10px;

                    span {
                        margin-left: 2px;
                        margin-right: 2px;
                    }
                }
            }
        }

        .gear {
            width: 100%;
            padding-bottom: 10px;

            button {
                display: inline;
                width: unset;
                height: unset;
                min-height: unset;
                padding: 0px 4px;
            }
        }

        .abilities,
        .gear {
            .name {
                font-weight: bolder;
            }
        }

        .bio {
            display: flex;
            flex-direction: column;
            width: 100%;
            align-items: center;
        }
    }
</style>

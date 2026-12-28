<script>
    import { stop } from "../../../utils/handlers";
    import { loc } from "../../../utils/loc";
    import DeleteButton from "../../fields/DeleteButton.svelte";
    import Portrait from "../../fields/Portrait.svelte";
    import UpdateInput from "../../fields/UpdateInput.svelte";
    let { app, context } = $props();
    let actor = $derived(context.actor);
    let edit = $derived(app.isEditable);

    function removeMap(id) {
        actor.update({ [`system.maps.-=${id}`]: null });
    }

    // Null if there is no scene, or we may not see it
    function sceneFor(map) {
        let scene = map.scene ? fromUuidSync(map.scene) : null;
        return scene?.testUserPermission(game.user, "OBSERVER") ? scene : null;
    }
</script>

<div class="container">
    <div class="row">
        <div class="col-4">
            <Portrait
                doc={actor}
                callback={(img) => app.setImage(img)}
                height="150px"
                {edit}
            />
        </div>
        <div class="col-8 fields">
            {#snippet field(key, path, tag = "input")}
                <label for={key}>{loc(`DS.guild.${key}`)}:</label>
                <UpdateInput name={key} doc={actor} {path} {tag} {...tag == "input" ? { type: "text" } : {}} />
            {/snippet}
            {@render field("name", "name")}
            {@render field("purpose", "system.purpose", "textarea")}
            {@render field("hierarchy", "system.hierarchy", "textarea")}
        </div>
    </div>

    <h1>{loc("DS.guild.maps")}</h1>
    <div class="maps">
        {#each Object.entries(actor.system.maps) as [id, map] (id)}
            {@const scene = sceneFor(map)}
            <div class="map">
                <Portrait doc={actor} path="system.maps.{id}.img" fallback="icons/svg/castle.svg" height="200px" {edit} />
                <div class="controls">
                    <UpdateInput name="map_title" doc={actor} path="system.maps.{id}.title" type="text" />
                    {#if scene}
                        <button
                            type="button"
                            class="view"
                            aria-label={loc("DS.guild.view_scene")}
                            data-tooltip={loc("DS.guild.view_scene")}
                            onclick={(e) => (stop(e), scene.view())}
                        >
                            <i class="fas fa-map"></i>
                        </button>
                    {/if}
                    {#if edit}
                        <DeleteButton label={loc("DS.controls.remove")} callback={() => removeMap(id)} />
                    {/if}
                </div>
            </div>
        {/each}
    </div>
    {#if edit}
        <p>{loc("DS.guild.maps_hint")}</p>
        <button type="button" class="add_map" onclick={(e) => (stop(e), actor.system.addMap())}>
            {loc("DS.guild.add_map")}
        </button>
    {/if}
</div>

<style lang="scss">
    .fields {
        display: flex;
        flex-direction: column;

        :global(textarea) {
            resize: vertical;
        }
    }

    .maps {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 10px;
    }

    .map {
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    .controls {
        width: 100%;
        display: flex;
        flex-direction: row;
        align-items: center;
    }

    .view {
        margin: 2px;
        aspect-ratio: 1 / 1;
    }
</style>

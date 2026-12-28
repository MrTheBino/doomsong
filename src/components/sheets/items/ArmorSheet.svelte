<script>
    import Portrait from "../../fields/Portrait.svelte";
    import PropertyPicker from "../../fields/PropertyPicker.svelte";
    import ProsemirrorField from "../../fields/ProsemirrorField.svelte";
    import { loc } from "../../../utils/loc";
    import { griddedCheckbox, griddedTextField } from "../GenericSheetSnippets.svelte";
    let { context, app } = $props();
    let edit = $derived(app.isEditable);
    let armor = $derived(context.item);
</script>

<div class="container">
    <div class="row">
        <div class="col">
            <div>
                <Portrait
                    height="128px"
                    style="margin-left: auto; margin-right: auto"
                    doc={armor}
                    {edit}
                />
            </div>
        </div>
    </div>
    {@render griddedTextField(armor, "Name", "name")}
    {@render griddedTextField(armor, "Other Tags", "system.tags")}
    {@render griddedTextField(armor, "Bulk", "system.bulk")}
    {@render griddedCheckbox(armor, "Shield", "system.is_shield")}
    {#if armor.system.is_shield}
        <p>{loc("DS.protection.shield")}</p>
    {:else}
        {@render griddedTextField(armor, "Base Protection", "system.protection")}
        <p>{loc("DS.protection.total")}: <b>{armor.system.total_protection}</b></p>
    {/if}
    <PropertyPicker item={armor} {edit} />

    <div class="row">
        <div class="col">
            <h2>Notes</h2>
            <ProsemirrorField doc={armor} path="system.notes"></ProsemirrorField>
        </div>
    </div>
</div>

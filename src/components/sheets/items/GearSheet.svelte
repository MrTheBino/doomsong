<script>
    import Portrait from "../../fields/Portrait.svelte";
    import ProsemirrorField from "../../fields/ProsemirrorField.svelte";
    import { loc } from "../../../utils/loc";
    import { griddedTextField } from "../GenericSheetSnippets.svelte";
    let { context, app } = $props();
    let gear = $derived(context.item);
    let edit = $derived(app.isEditable);
</script>

<div class="container">
    <div class="row">
        <div class="col">
            <div>
                <Portrait
                    height="128px"
                    style="margin-left: auto; margin-right: auto"
                    doc={gear}
                    {edit}
                />
            </div>
        </div>
    </div>
    {@render griddedTextField(gear, "Name", "name")}
    {@render griddedTextField(gear, "Bulk", "system.bulk")}
    <div data-tooltip={loc("DS.gear.quantity_tooltip")}>
        {@render griddedTextField(gear, loc("DS.gear.quantity"), "system.quantity")}
    </div>

    <div class="row">
        <div class="col">
            <h2>Notes</h2>
            <ProsemirrorField doc={gear} path="system.notes"></ProsemirrorField>
        </div>
    </div>
</div>

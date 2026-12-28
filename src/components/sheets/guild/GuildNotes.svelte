<script>
    import { loc } from "../../../utils/loc";
    import ProsemirrorField from "../../fields/ProsemirrorField.svelte";
    let { context } = $props();
</script>

<div class="container">
    <h1>{loc("DS.guild.notes")}</h1>
    <ProsemirrorField doc={context.actor} path="system.notes"></ProsemirrorField>
</div>

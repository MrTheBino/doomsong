<script>
    import { resolveDotpath } from "../../utils/paths";
    import { canEdit } from "../../utils/ownership";

    let { doc, path, ...restProps } = $props();
    let content = $derived(resolveDotpath(doc, path));

    function save(e) {
        doc.update({ [path]: e.target.value });
    }
</script>

<!-- <div class="editor" {@attach editorAttachment}></div>-->
{#if canEdit(doc)}
    <prose-mirror
        value={content}
        onsave={save}
        onclose={close}
        collaborate
        data-document-uuid={doc.uuid}
        name={path}
        {...restProps}
    ></prose-mirror>
{:else}
    <!-- Collaborative editing is refused to anyone else, and in locked compendiums -->
    <div>{@html content}</div>
{/if}


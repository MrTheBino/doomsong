<script>
    import { loc } from "../../utils/loc";

    /** A short summary of an item's properties and other tags
     * @type {({ item: Item })}
     */
    let { item } = $props();

    let properties = $derived([...item.system.properties]);
</script>

<p class="tags">
    {#each properties as property, index (property)}
        {#if index > 0},{/if}
        <span data-tooltip={loc(`DS.properties.${item.type}.${property}.tooltip`)}
            >{loc(`DS.properties.${item.type}.${property}.label`)}</span
        >{/each}{#if properties.length && item.system.tags},{/if}
    {item.system.tags}
</p>

<style lang="scss">
    p {
        margin: 0px;
    }
</style>

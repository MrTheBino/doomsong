<script>
    import { loc } from "../../utils/loc";
    import { stopProp } from "../../utils/handlers";

    /** Checkboxes for the properties of a weapon or a piece of armor
     * @type {({ item: Item, edit: boolean })}
     */
    let { item, edit = true } = $props();

    let known = $derived(item.system.constructor.PROPERTIES);

    function toggle(property, checked) {
        let properties = new Set(item.system.properties);
        if (checked) properties.add(property);
        else properties.delete(property);
        item.update({ "system.properties": [...properties] });
    }
</script>

<div class="properties">
    {#each known as property (property)}
        <label data-tooltip={loc(`DS.properties.${item.type}.${property}.tooltip`)}>
            <input
                type="checkbox"
                name={property}
                disabled={!edit}
                checked={item.system.properties.has(property)}
                onchange={(e) => toggle(property, stopProp(e).target.checked)}
            />
            {loc(`DS.properties.${item.type}.${property}.label`)}
        </label>
    {/each}
</div>

<style lang="scss">
    .properties {
        display: grid;
        grid-template-columns: 1fr 1fr;
        border: 1px solid black;
        padding: 5px;
        margin: 5px 0px;
    }

    label {
        display: flex;
        align-items: center;
    }
</style>

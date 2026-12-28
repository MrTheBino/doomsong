<script>
    import { stop } from "../../../utils/handlers";
    import { loc } from "../../../utils/loc";
    import GuildContract from "./GuildContract.svelte";
    import GuildNotes from "./GuildNotes.svelte";
    import GuildOverview from "./GuildOverview.svelte";
    import GuildRoster from "./GuildRoster.svelte";
    import GuildSupplies from "./GuildSupplies.svelte";
    let { app, context } = $props();
    const TABS = {
        overview: GuildOverview,
        roster: GuildRoster,
        supplies: GuildSupplies,
        contract: GuildContract,
        notes: GuildNotes,
    };
    let tab = $state("overview");
    let Tab = $derived(TABS[tab]);
</script>

<form class="root" onsubmit={stop}>
    <button hidden disabled>Snake Eater</button>
    <div class="tabs">
        {#each Object.keys(TABS) as tab_id}
            <button
                class={{ tab: true, invert: tab_id == tab }}
                onclick={(e) => (stop(e), (tab = tab_id))}
            >
                {loc(`DS.guild.${tab_id}`)}
            </button>
        {/each}
    </div>

    <div class="body">
        <Tab {app} {context} />
    </div>
</form>

<style lang="scss">
    .tabs {
        display: flex;
        flex-direction: row;
        border-bottom: solid black 1px;
        padding-left: 20px;

        button {
            height: 3em;
        }
    }
</style>

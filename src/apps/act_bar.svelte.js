import ActBar from "../components/combat/act_bar/ActBar.svelte";
import { SvelteApplicationMixin } from "../overrides/svelte_mixin.svelte";

/** The bar at the top of the screen, showing who acts when. Empty while there is no active combat */
export class ActBarApp extends SvelteApplicationMixin(foundry.applications.api.ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: "doomsong-act-bar",
        classes: ["doomsong"],
        window: {
            frame: false,
            positioned: false
        },
        svelte: {
            component: ActBar
        }
    }

    // Have a single one, for as long as the game runs
    static init() {
        let app = new ActBarApp();
        game.combats.apps.push(app); // Render whenever a combat is created, activated or deleted
        Hooks.on("hoverToken", (token, hovered) => {
            app.props.highlighted = hovered ? token.id : null;
        });
        return app.render({ force: true });
    }

    async _prepareContext() {
        return {
            combat: game.combats.find(x => x.active)
        };
    }

    // Put it between the scene navigation and the sidebar, where it scales with the rest of the interface
    async _insertElement(element) {
        document.getElementById(element.id)?.remove();
        document.getElementById("ui-top").append(element);
    }
}

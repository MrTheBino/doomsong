<script>
    import { stop } from "../../../utils/handlers"
    import { RollerApp } from "../../../apps/roll_app.svelte";
    /**
     * @type {({
     *  text: string,
     *  actor: Actor,
     *  roll_type: string,
     *  bonus: number,
     *  difficulty: number | undefined,
     *  attack_text: import("../../../utils/attack_text").AttackText | null
     * })}
     */
    let { text, actor, roll_type, bonus, difficulty, attack_text = null } = $props();

    let fixed_roll_type = $derived(roll_type.trim().toLowerCase());

    function onclick(e) {
        stop(e);
        RollerApp.prompt(actor, {
            roll: {
                roll_type: fixed_roll_type,
                difficulty,
                attack_text,
                preset_choices: {
                    extras: bonus
                }
            }
        });
    }
</script>

<button type="button" {onclick}>{text}</button>

<style lang="scss"> 
    button {
        display: inline;
        padding: 0px 4px;
        width: unset;
        height: unset;
        min-height: unset;
        pointer-events: all;
    }
</style>

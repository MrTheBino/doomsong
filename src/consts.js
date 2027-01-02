
export const DOOMSONG = {
    // The system id
    id: "doomsong",

    // The keys for various settings
    settings: {
        init: {
            calendar: "init_calendar",
            combat: "init_combat"
        },
        combat: {
            view_acts: {
                key: "view_acts",
                options: {
                    before_plan: "Before players plan",
                    after_plan: "After players confirm plans",
                    next_act: "Only within the span of an act",
                    never: "Never",
                }
            },
            view_moves: {
                key: "view_actions",
                options: {
                    all_for_act: "All actions for an act will be displayed",
                    on_click_temp: "Actions will be revealed as the Game Master clicks on them, and be visible for this act only",
                    // on_click_perm: "Actions will be revealed as the Game Master clicks on them, and be visible forevermore",
                    never: "Never"
                }

            },
            // Whether this client only wants to see the portraits, not the actions
            compact_bar: {
                key: "compact_act_bar"
            }
        }
    },

    socket: {
        attack: "UPDATE_ATTACK_FLOW",
        suspense: "SUSPENSE",
        doom: "DOOM",
        tally: "TALLY",
        move_gear: "MOVE_GEAR"
    },

    // Keys for combat status flags
    combat: {
        phases: {
            begin: "Round Begins",
            set: "Set Action Dice",
            acts: "Acts",
            end: "End of Round",
            retreat: "Retreat"
        }
    },

    // Conditions that roll results can hand out. Labels are at DS.conditions.<key>
    condition_icons: {
        furious: "icons/svg/fire.svg",
        exhausted: "icons/svg/downgrade.svg",
        bleeding: "icons/svg/blood.svg",
        uneasy: "icons/svg/terror.svg",
        morose: "icons/svg/degen.svg",
        pensive: "icons/svg/daze.svg",
        starving: "icons/svg/tankard.svg"
    }
}
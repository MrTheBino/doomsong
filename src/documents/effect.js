import { readDeathText } from "../utils/death_text";
import skull from "$assets/icons/skull_white.png";

const DOOM = {
    id: "doomed",
    name: "DS.status.doomed",
    img: skull
}

export function setupStatuses() {
    CONFIG.statusEffects.push(DOOM);
    Hooks.on("createActiveEffect", remindOfDeath);
}

// However a creature died, tell the GM what this sets in motion
function remindOfDeath(effect, _options, userId) {
    let actor = effect.parent;
    if (userId != game.user.id || !effect.statuses.has("dead") || actor?.type != "npc") return;
    let scene = actor.token?.parent ?? canvas.scene;
    let others = new Set((scene?.tokens.contents ?? []).map(t => t.actor).filter(a => a && a != actor && !a.statuses.has("dead")));
    let reminders = readDeathText(actor, [...others]);
    let loot = actor.items.filter(i => i.flags[game.system.id]?.stolen_from).map(i => i.name);
    if (!reminders.length && !loot.length) return;
    ChatMessage.create({
        whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
        content: actor.name,
        flags: { [game.system.id]: { type: "death", actor: (actor.token ?? actor).uuid, name: actor.name, reminders, loot } }
    });
}
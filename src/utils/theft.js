import { DOOMSONG } from "../consts";
import { warnOnNoGM } from "./ownership";
import { sendSocket } from "./socket.svelte";

/**
 * Move one piece of gear to someone else. If we can't do that ourselves, the GM does
 * @param {Item} item
 * @param {Actor} recipient
 * @param {"stolen" | "returned"} reason
 */
export async function moveGear(item, recipient, reason) {
    if (item.isOwner && recipient.isOwner) return doMove(item, recipient, reason);
    warnOnNoGM(`No GM is online to hand ${item.name} over`);
    sendSocket(DOOMSONG.socket.move_gear, { item: item.uuid, recipient: recipient.uuid, reason });
}

export function onReceiveMoveGear({ item, recipient, reason }) {
    if (!game.users.activeGM?.isSelf) return;
    [item, recipient] = [fromUuidSync(item), fromUuidSync(recipient)];
    if (item && recipient) return doMove(item, recipient, reason);
}

async function doMove(item, recipient, reason) {
    let owner = item.actor;
    let data = item.toObject();
    delete data._id;
    data.system.quantity = 1;
    // Remember who to give it back to
    foundry.utils.setProperty(data, `flags.${game.system.id}.stolen_from`, reason == "stolen" ? owner.uuid : null);

    // Back to where it came from. Weapons and armor are never just one of many
    let existing = reason == "returned" && item.type == "gear" && recipient.items.find(i => i.type == "gear" && i.name == item.name);
    if (existing) await existing.update({ "system.quantity": existing.system.quantity + 1 });
    else await recipient.createEmbeddedDocuments("Item", [data]);

    if (item.system.quantity > 1) await item.update({ "system.quantity": item.system.quantity - 1 });
    else await item.delete();

    let escape = foundry.utils.escapeHTML;
    let [thief, victim] = reason == "stolen" ? [recipient, owner] : [owner, recipient];
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: recipient, token: recipient.token }),
        content: game.i18n.format(`DS.consequence.${reason}`, { thief: escape(thief.name), name: escape(victim.name), item: escape(item.name) })
    });
}

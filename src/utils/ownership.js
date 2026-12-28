

// Returns a list of _online_ users who have at least the given level of ownership of a document
export function onlineOwners(document, level = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER) {
    return owners(document, level).filter(u => u.active);
}

// Returns a list of users who have at least the given level of ownership of a document
export function owners(document, level = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER) {
    // Tokens ask their actor. Gamemasters always own everything
    return game.users.filter(u => u.active && document.testUserPermission(u, level));
}

export function warnOnNoGM(message) {
    if(!game.users.some(x => x.active && x.isGM)) {
        ui.notifications.warn(message);
    }
}
// How many player characters there are, whether their players are online or not. Always at least 1
export function partySize() {
    return Math.max(1, game.users.filter(u => !u.isGM && u.character).length);
}

// Whether we may change a document. Nobody can change anything in a locked compendium, not even its owner
export function canEdit(document) {
    return document.isOwner && !(document.pack && game.packs.get(document.pack)?.locked);
}

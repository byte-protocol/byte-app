package org.bytenet.app;

/**
 * The twin of NodeService for the handover every NodeService.RENEW_MS (release watch run 25): a vendor battery app ends a
 * foreground service that has been running for an hour, so the node's service is never that old. Same node, same
 * channel, its own notification id, so the old notification can go while this one stays.
 */
public class NodeServiceRelay extends NodeService {
    static final int RELAY_NOTE_ID = 7302;

    @Override
    int noteId() { return RELAY_NOTE_ID; }
}

package org.bytenet.app;

import java.util.Map;

/** What ChatService needs from Bluetooth: ask a device nearby (one request line, one reply line) and know who was heard lately. */
interface BleTransport {
    /** One exchange like over TCP: send the request line, return the reply line. Throws when the device cannot be reached. */
    String exchange(String address, String request) throws Exception;

    /** Device address -> time (ms) it was last heard, only devices that advertise the BYTE service. */
    Map<String, Long> seen();

    /** "on", or a reason ("off", "unsupported", "permission", "advertising failed (n)", ...), for the self-test and the status line. */
    String state();

    /** Called every 3 s by ChatService: start again after Android switched Bluetooth off and on, stop being "on" while it is off. */
    default void tick() { }
}

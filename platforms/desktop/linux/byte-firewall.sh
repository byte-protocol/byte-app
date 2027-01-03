#!/bin/sh
# BYTE: open the firewall for the chat (on) or remove the rules again (off). Runs as root (postinst or pkexec).
# Private networks only, only the two BYTE ports: 47471/udp (beacon) and 47472/tcp (letters). Detects ufw and firewalld;
# if neither is active there is nothing to do. Last output line: "firewall=<kind> result=<ok|nothing|error>".
PATH="$PATH:/usr/sbin:/sbin"; export PATH
ACT="${1:-on}"
NETS="10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16"
FAILED=0

if command -v ufw >/dev/null 2>&1 && grep -qx "ENABLED=yes" /etc/ufw/ufw.conf 2>/dev/null; then
  KIND=ufw
  for n in $NETS; do
    if [ "$ACT" = on ]; then
      ufw allow from "$n" to any port 47472 proto tcp comment BYTE >/dev/null || FAILED=1
      ufw allow from "$n" to any port 47471 proto udp comment BYTE >/dev/null || FAILED=1
    else
      ufw delete allow from "$n" to any port 47472 proto tcp >/dev/null 2>&1
      ufw delete allow from "$n" to any port 47471 proto udp >/dev/null 2>&1
    fi
  done
elif command -v firewall-cmd >/dev/null 2>&1 && [ "$(firewall-cmd --state 2>/dev/null)" = running ]; then
  KIND=firewalld
  for n in $NETS; do
    for r in "port port=47472 protocol=tcp" "port port=47471 protocol=udp"; do
      rule="rule family=ipv4 source address=$n $r accept"
      if [ "$ACT" = on ]; then
        firewall-cmd --permanent --add-rich-rule="$rule" >/dev/null 2>&1 || FAILED=1
        firewall-cmd --add-rich-rule="$rule" >/dev/null 2>&1
      else
        firewall-cmd --permanent --remove-rich-rule="$rule" >/dev/null 2>&1
        firewall-cmd --remove-rich-rule="$rule" >/dev/null 2>&1
      fi
    done
  done
else
  echo "firewall=none result=nothing"
  exit 0
fi
if [ "$FAILED" = 0 ]; then echo "firewall=$KIND result=ok"; else echo "firewall=$KIND result=error"; exit 1; fi
